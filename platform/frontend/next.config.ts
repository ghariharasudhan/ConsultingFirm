import path from "node:path";
import type { NextConfig } from "next";

// Server-only. The browser always calls /api/v1/* on this app's own origin and
// Next forwards to FastAPI, so the session cookie is first-party and no CORS
// is needed in any environment.
const API_PROXY_TARGET = process.env.API_PROXY_TARGET ?? "http://localhost:8000";

const nextConfig: NextConfig = {
  outputFileTracingRoot: __dirname,
  turbopack: { root: path.join(__dirname) },
  devIndicators: false, // the dev badge covers the account menu or a drawer's Save button; errors still show
  experimental: { proxyTimeout: 120_000 },
  async rewrites() {
    return [{ source: "/api/v1/:path*", destination: `${API_PROXY_TARGET}/api/v1/:path*` }];
  },
};

export default nextConfig;
