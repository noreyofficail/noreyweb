import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Self-contained server for the Docker image (the Dockerfile sets NEXT_OUTPUT=standalone).
  // Buildpack hosts (AletCloud) run `next start`, which needs the regular build output.
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  poweredByHeader: false,
  cacheComponents: true,
  partialPrefetching: true,
  async headers() {
    return [
      {
        // no framing by other sites, no MIME guessing, no full URLs leaked to other sites
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
      {
        // the 3D stage's files are always asked for with ?v= (src/components/site/stage/assets.ts), which
        // changes whenever they do: kept for a year, so a returning visitor downloads nothing
        source: "/stage/:file*",
        has: [{ type: "query", key: "v" }],
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },
};

export default nextConfig;
