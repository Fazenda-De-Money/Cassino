#!/usr/bin/env node
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

function dirBytes(dir) {
  if (!fs.existsSync(dir)) return 0;
  let total = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) total += dirBytes(full);
    else if (entry.isFile() && entry.name.endsWith(".js")) total += fs.statSync(full).size;
  }
  return total;
}

function readPortPid(port) {
  const out = execSync(`ss -tlnp 2>/dev/null || true`, { encoding: "utf8" });
  const line = out.split("\n").find((l) => l.includes(`127.0.0.1:${port}`));
  const match = line?.match(/pid=(\d+)/);
  return match ? Number(match[1]) : null;
}

function readProcMemory(pid) {
  if (!pid) return null;
  const status = fs.readFileSync(`/proc/${pid}/status`, "utf8");
  const extract = (key) => {
    const m = status.match(new RegExp(`^${key}:\\s+(\\d+)\\s+kB`, "m"));
    return m ? Number(m[1]) : null;
  };
  const rollup = fs.readFileSync(`/proc/${pid}/smaps_rollup`, "utf8");
  const pssMatch = rollup.match(/^Pss:\s+(\d+)\s+kB/m);
  return {
    pid,
    rssKb: extract("VmRSS"),
    rssAnonKb: extract("RssAnon"),
    rssFileKb: extract("RssFile"),
    pssKb: pssMatch ? Number(pssMatch[1]) : null,
  };
}

async function benchRoutes(baseUrl, routes, repeat = 20) {
  const latencies = {};
  for (const r of routes) {
    const times = [];
    for (let i = 0; i < repeat; i++) {
      const start = performance.now();
      const res = await fetch(`${baseUrl}${r}`, { cache: "no-store" });
      await res.arrayBuffer();
      times.push(performance.now() - start);
    }
    times.sort((a, b) => a - b);
    const avg = times.reduce((a, b) => a + b, 0) / times.length;
    latencies[r] = {
      avgMs: Number(avg.toFixed(2)),
      p95Ms: Number(times[Math.floor(times.length * 0.95)].toFixed(2)),
    };
  }
  return latencies;
}

async function main() {
  const backofficeChunks = dirBytes(path.resolve("..", "backoffice", ".next", "static", "chunks"));
  const playerChunks = dirBytes(path.resolve(".next", "static", "chunks"));

  const pid3000 = readPortPid(3000);
  const pid3002 = readPortPid(3002);

  const before3000 = readProcMemory(pid3000);
  const before3002 = readProcMemory(pid3002);

  const boRoutes = pid3000 ? await benchRoutes("http://127.0.0.1:3000", ["/login", "/api/v1/auth/csrf"], 25) : null;
  const plRoutes = pid3002
    ? await benchRoutes("http://127.0.0.1:3002", ["/", "/catalog", "/simulation", "/api/catalog", "/api/services/health"], 25)
    : null;

  const after3000 = readProcMemory(pid3000);
  const after3002 = readProcMemory(pid3002);

  console.log(
    JSON.stringify(
      {
        measuredAt: new Date().toISOString(),
        chunksBytes: { backoffice: backofficeChunks, player: playerChunks },
        backoffice: { before: before3000, after25ReqsPerRoute: after3000, latencies: boRoutes },
        player: { before: before3002, after25ReqsPerRoute: after3002, latencies: plRoutes },
      },
      null,
      2,
    ),
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
