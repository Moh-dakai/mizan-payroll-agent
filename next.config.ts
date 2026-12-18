import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  serverExternalPackages: ["@terminal3/t3n-sdk"],
  outputFileTracingIncludes: {
    "/api/**": ["./node_modules/@terminal3/t3n-sdk/dist/wasm/**/*"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
