import path from "node:path";
import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

const currentDir = path.dirname(fileURLToPath(import.meta.url));

// A origem do serviço pgsoft-h5 entra no frame-src derivada do env: fora
// desta máquina (túnel público, PC do dono) o H5 não vive em localhost.
// Sem PG_SOFT_H5_URL o valor é http://localhost, como sempre foi.
const pgSoftFrameOrigin = new URL(
  process.env.PG_SOFT_H5_URL ?? "http://localhost",
).origin;

// No dev o react-refresh do webpack avalia código em runtime; sem
// 'unsafe-eval' o CSP o derruba e a página hydration-morta fica presa no
// estado de carregamento. Em produção o CSP fica igual ao de sempre.
const scriptSrc =
  process.env.NODE_ENV === "development"
    ? "script-src 'self' 'unsafe-inline' 'unsafe-eval'"
    : "script-src 'self' 'unsafe-inline'";

const baseCsp =
  `default-src 'self'; ${scriptSrc}; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self' ${pgSoftFrameOrigin}; frame-src 'self' ${pgSoftFrameOrigin}; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'`;

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
  ...(process.env.NODE_ENV === "production"
    ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }]
    : []),
];

const arcadeHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
  {
    key: "Content-Security-Policy",
    value:
      "default-src 'self'; script-src 'self' 'unsafe-inline' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; media-src 'self' data: blob:; connect-src 'self' data: blob:; worker-src 'self' blob:; frame-ancestors 'self'; base-uri 'self'; form-action 'self'; object-src 'none'",
  },
];

const PREVIEW_ONLY_PREFIXES = [
  "/design-lab",
  "/mobile-shell-preview",
  "/auth-preview",
  "/storybook",
  "/diagnostics",
] as const;

// Origens extras aceitas pelo dev server (túneis do Colab pro PC do dono).
// Sem elas o websocket do HMR vem 502 e o runtime dev briga com a página.
const allowedDevOrigins = (process.env.NEXT_ALLOWED_DEV_ORIGINS ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // shortcut: indicador de dev oculto só no laboratório para screenshots limpos.
  ...(process.env.DESIGN_LAB === "1" ? { devIndicators: false as const } : {}),
  // No Next 16 `allowedDevOrigins` é raiz do config (no 15 vivia em `experimental`).
  allowedDevOrigins,
  experimental: {
    optimizePackageImports: ["lucide-react"],
  },
  turbopack: {
    root: currentDir,
  },
  async redirects() {
    const pages: Array<[string, string]> = [
      ["/profile", "/account/profile"],
      ["/settings", "/account/preferences"],
      ["/security", "/account/security"],
      ["/history", "/account/history"],
      ["/help", "/account/support"],
    ];
    const categories: Array<[string, string]> = [
      ["featured", "/catalog?cat=destaques"],
      ["slots", "/catalog?cat=slots"],
      ["classics", "/catalog?cat=classicos"],
      ["other", "/catalog?cat=outros"],
      ["favorites", "/favorites"],
      ["recent", "/recent"],
    ];
    return [
      ...pages.map(([source, destination]) => ({ source, destination, permanent: false })),
      ...categories.map(([value, destination]) => ({
        source: "/catalog",
        has: [{ type: "query" as const, key: "category", value }],
        // Evita loop quando /catalog?cat=x&category=x já possui parâmetro canônico.
        missing: [{ type: "query" as const, key: "cat" }],
        destination,
        permanent: false,
      })),
    ];
  },
  async rewrites() {
    // Prévias técnicas/laboratório existem só em dev ou com DESIGN_LAB=1; no build de produção respondem 404 real.
    const hideTechnicalPreviews = process.env.NODE_ENV === "production" && process.env.DESIGN_LAB !== "1";
    const previewBlocks = hideTechnicalPreviews
      ? PREVIEW_ONLY_PREFIXES.flatMap((prefix) => [
          { source: `${prefix}/:path*`, destination: "/__preview-indisponivel" },
          { source: prefix, destination: "/__preview-indisponivel" },
        ])
      : [];
    return {
      beforeFiles: previewBlocks,
      afterFiles: [
        { source: "/arcade/:slug", destination: "/arcade/:slug/index.html" },
        { source: "/arcade/:slug/", destination: "/arcade/:slug/index.html" },
      ],
      fallback: [],
    };
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
      {
        source: "/api/:path*",
        headers: [
          { key: "Cache-Control", value: "no-store" },
          { key: "Content-Security-Policy", value: "default-src 'none'; frame-ancestors 'none'; base-uri 'none'" },
        ],
      },
      {
        source: "/arcade/:path*",
        headers: arcadeHeaders,
      },
      {
        source: "/design-lab/:path*",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          {
            key: "Content-Security-Policy",
            value: baseCsp.replace("frame-ancestors 'none'", "frame-ancestors 'self'"),
          },
        ],
      },
      // shortcut: SOMENTE em dev com DESIGN_LAB=1 — libera iframe same-origin em `/` para o comparador /design-lab/current.
      ...(process.env.DESIGN_LAB === "1"
        ? [
            {
              source: "/(.*)",
              headers: [
                { key: "X-Frame-Options", value: "SAMEORIGIN" },
                {
                  key: "Content-Security-Policy",
                  value: baseCsp.replace("frame-ancestors 'none'", "frame-ancestors 'self'"),
                },
              ],
            },
          ]
        : []),
    ];
  },
};

export default nextConfig;
