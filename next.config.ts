import type { NextConfig } from "next";

const config: NextConfig = {
  // Flat drawings show compression sooner than photos do
  images: { qualities: [75, 90] },
  poweredByHeader: false,
  // Lets the live tests build beside the demo
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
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
