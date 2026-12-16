import type { NextConfig } from "next";

function resolveApiOrigin(): string {
  const raw =
    process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api/v1";
  try {
    return new URL(raw).origin;
  } catch {
    return "http://localhost:4000";
  }
}

function buildContentSecurityPolicy(): string {
  const isDev = process.env.NODE_ENV === "development";
  const apiOrigin = resolveApiOrigin();

  // Next.js App Router emits inline RSC flight payload bootstrap scripts on SSR/static routes,
  // and Recharts / Radix UI / Sonner use inline styles; removing 'unsafe-inline' requires
  // dynamic per-request nonce middleware across all App Router pages.
  const scriptDirectives = isDev
    ? ["'self'", "'unsafe-inline'", "'unsafe-eval'"]
    : ["'self'", "'unsafe-inline'"];

  const connectDirectives = isDev
    ? ["'self'", apiOrigin, "http://localhost:4000", "ws://localhost:3000"]
    : ["'self'", apiOrigin];

  const directives = [
    "default-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    `script-src ${scriptDirectives.join(" ")}`,
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data:",
    // Institution logos and student photo URLs may reference external HTTPS origins.
    "img-src 'self' data: blob: https:",
    `connect-src ${Array.from(new Set(connectDirectives)).join(" ")}`,
  ];

  if (!isDev && apiOrigin.startsWith("https://")) {
    directives.push("upgrade-insecure-requests");
  }

  return directives.join("; ");
}

const nextConfig: NextConfig = {
  reactStrictMode: true,
  async headers() {
    const csp = buildContentSecurityPolicy();
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          { key: "X-DNS-Prefetch-Control", value: "off" },
        ],
      },
    ];
  },
};

export default nextConfig;
