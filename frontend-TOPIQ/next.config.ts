import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

const backend = process.env.DJANGO_BACKEND_URL || "http://127.0.0.1:8000";
const backendOrigin = new URL(backend);
if (!["http:", "https:"].includes(backendOrigin.protocol) || backendOrigin.username ||
    backendOrigin.password || backendOrigin.pathname !== "/" || backendOrigin.search || backendOrigin.hash) {
  throw new Error("DJANGO_BACKEND_URL must be an HTTP(S) origin without credentials or a path.");
}

const nextConfig: NextConfig = {
  output: "standalone",
  reactStrictMode: true,
  experimental: { proxyTimeout: 180000 },
  async headers() {
    return [{ source: "/garu-0.13.0/:path*", headers: [
      { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
    ] }];
  },
  // Preserve Django's trailing-slash API URLs through the proxy.
  skipTrailingSlashRedirect: true,
  // Keep locale rewrites on the same origin when Next binds to a loopback IP.
  skipProxyUrlNormalize: true,
  turbopack: {
    root: fileURLToPath(new URL(".", import.meta.url)),
  },
  async rewrites() {
    return [
      { source: "/api/auth/:path*", destination: `${backendOrigin.origin}/api/auth/:path*/` },
      { source: "/api/pbt/:path*", destination: `${backendOrigin.origin}/api/pbt/:path*/` },
      { source: "/api/me/reading-ability/", destination: `${backendOrigin.origin}/api/me/reading-ability/` },
      { source: "/api/me/abilities/", destination: `${backendOrigin.origin}/api/me/abilities/` },
      { source: "/api/level-test/:path*", destination: `${backendOrigin.origin}/api/level-test/:path*/` },
      { source: "/api/ibt/:path*", destination: `${backendOrigin.origin}/api/ibt/:path*/` },
      { source: "/api/vocabulary/:path*", destination: `${backendOrigin.origin}/api/vocabulary/:path*/` },
      { source: "/api/writing/:path*", destination: `${backendOrigin.origin}/api/writing/:path*/` },
      { source: "/api/credits/:path*", destination: `${backendOrigin.origin}/api/credits/:path*/` },
      { source: "/api/plans/:path*", destination: `${backendOrigin.origin}/api/plans/:path*/` },
      { source: "/api/subscriptions/me/", destination: `${backendOrigin.origin}/api/subscriptions/me/` },
      { source: "/api/subscriptions/me/plan-change/", destination: `${backendOrigin.origin}/api/subscriptions/me/plan-change/` },
      { source: "/api/csrf/", destination: `${backendOrigin.origin}/api/csrf/` },
    ];
  },
};

export default nextConfig;
