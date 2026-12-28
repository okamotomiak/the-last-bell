import type { NextConfig } from "next";

// Everything runs in the browser, so the build is a plain static folder (out/) that any host can serve.
const nextConfig: NextConfig = {
  output: "export",
  // Let a live playtest finish loading its workers while a new build is prepared.
  ...(process.env.BELL_PREVIEW === "1" && { distDir: "build/preview" }),
  turbopack: { root: __dirname, rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } } },
};

export default nextConfig;
