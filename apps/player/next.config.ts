import path from "node:path";
import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

const currentDir = path.dirname(fileURLToPath(import.meta.url));

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
  {
    key: "Content-Security-Policy",
    value:
      "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'",
  },
];

const nextConfig: NextConfig = {
  // shortcut: indicador de dev oculto só no laboratório para screenshots limpos.
  ...(process.env.DESIGN_LAB === "1" ? { devIndicators: false as const } : {}),
  experimental: {
    optimizePackageImports: ["lucide-react"],
  },
  turbopack: {
    root: currentDir,
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
      // shortcut: SOMENTE na worktree design-lab — libera iframe same-origin para o comparador
      // de dispositivos (/design-lab). Não levar para a main; remover na missão de implementação.
      ...(process.env.DESIGN_LAB === "1"
        ? [
            {
              source: "/(.*)",
              headers: [
                { key: "X-Frame-Options", value: "SAMEORIGIN" },
                {
                  key: "Content-Security-Policy",
                  value: securityHeaders[4].value.replace("frame-ancestors 'none'", "frame-ancestors 'self'"),
                },
              ],
            },
          ]
        : []),
    ];
  },
};

export default nextConfig;
