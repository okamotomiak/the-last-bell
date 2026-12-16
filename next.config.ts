import type { NextConfig } from "next";

// Everything runs in the browser, so the build is a plain static folder (out/) that any host can serve.
const nextConfig: NextConfig = {
  output: "export",
  turbopack: { root: __dirname, rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } } },
};

export default nextConfig;
