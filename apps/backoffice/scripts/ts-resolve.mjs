// Hook de resolução para executar CLIs TypeScript do Backoffice com Node puro (--experimental-strip-types):
// mapeia "@/..." para src/ e completa a extensão .ts / index.ts, como o bundler do Next faz.
import { register } from "node:module";
import { existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

if (!globalThis.__czTsResolveRegistered) {
  globalThis.__czTsResolveRegistered = true;
  register(import.meta.url);
}

const SRC = new URL("../src/", import.meta.url);

export async function resolve(specifier, context, next) {
  let target = null;
  if (specifier.startsWith("@/")) target = new URL(specifier.slice(2), SRC);
  else if ((specifier.startsWith("./") || specifier.startsWith("../")) && context.parentURL?.startsWith("file:"))
    target = new URL(specifier, context.parentURL);
  if (target && !/\.[cm]?[jt]s$/.test(target.pathname)) {
    const base = fileURLToPath(target);
    for (const candidate of [`${base}.ts`, `${base}/index.ts`]) {
      if (existsSync(candidate)) return next(pathToFileURL(candidate).href, context);
    }
  }
  return next(target ? target.href : specifier, context);
}
