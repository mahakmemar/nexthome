import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // Social previews must be in the first HTML head, including new crawler agents.
  htmlLimitedBots: /.*/,
  // The simulate scripts build into their own folder so they never clash with a running `npm run dev`.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  async headers() {
    return [{ source: "/sw.js", headers: [
      { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
      { key: "Service-Worker-Allowed", value: "/" },
      { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
    ] }];
  },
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
