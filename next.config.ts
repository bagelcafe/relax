import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // Forest photos from foresttrip's facility search (lib/forests/forest-info.json).
    remotePatterns: [new URL("https://image.foresttrip.go.kr/ino/**")],
  },
};

export default nextConfig;
