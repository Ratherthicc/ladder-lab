import path from "node:path";
import type { NextConfig } from "next";

/** Where `/api/*` is forwarded. Server-only and read at build time (ADR 0004). */
const apiUrl = process.env.API_URL ?? "http://localhost:8000";

/**
 * Workspace packages ship TypeScript source, so Next transpiles them.
 * Standalone output traced from the repo root keeps the Docker image small.
 */
const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  transpilePackages: ["@ladderlab/sim-engine", "@ladderlab/api-client"],
  output: "standalone",
  outputFileTracingRoot: path.join(__dirname, "../.."),
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${apiUrl}/:path*` }];
  },
};

export default nextConfig;
