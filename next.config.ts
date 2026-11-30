import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // The simulate scripts build into their own folder so they never clash with a running `npm run dev`.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  async redirects() {
    return [{
      source: "/:path*",
      has: [{ type: "host", value: "www.theswapcommunity.com" }],
      destination: "https://theswapcommunity.com/:path*",
      permanent: true,
    }];
  },
  images: {
    remotePatterns: [{ protocol: "https", hostname: "picsum.photos" }],
  },
};

export default nextConfig;
