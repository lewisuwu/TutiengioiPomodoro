import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async headers() {
    const immutableAssets = [
      { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
    ];
    return [
      { source: "/cursors/:path*", headers: immutableAssets },
      { source: "/companions/:path*", headers: immutableAssets },
      { source: "/images/:path*", headers: immutableAssets },
    ];
  },
};

export default nextConfig;
