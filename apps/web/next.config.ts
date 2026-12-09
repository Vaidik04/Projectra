import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@projectra/contracts", "@projectra/sdk"],
};

export default nextConfig;
