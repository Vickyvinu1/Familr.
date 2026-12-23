import type { NextConfig } from "next";

const config: NextConfig = {
  // Flat drawings show compression sooner than photos do
  images: { qualities: [75, 90] },
  poweredByHeader: false,
  // Lets the live tests build beside the demo
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
  // Sign-in is kept per address, so the live site uses one. Temporary, so browsers don't remember it if the address changes.
  async redirects() {
    return [{ source: "/:path*", has: [{ type: "host", value: "familr-live.vercel.app" }], destination: "https://familr-live-tru-light.vercel.app/:path*", permanent: false }];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
};
export default config;
