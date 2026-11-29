import type { NextConfig } from "next";

// Static export keeps Vercel Free Tier Serverless Functions and Edge Requests near zero.
const nextConfig: NextConfig = {
  output: "export",
  devIndicators: false,
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
