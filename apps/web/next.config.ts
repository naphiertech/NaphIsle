import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@naphisle/island-core", "@naphisle/island-ui"],
  outputFileTracingRoot: path.join(__dirname, "../.."),
};

export default nextConfig;
