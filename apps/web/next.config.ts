import path from "node:path";
import type { NextConfig } from "next";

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
};

export default nextConfig;
