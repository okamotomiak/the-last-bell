import type { NextConfig } from "next";

// Everything runs in the browser, so the build is a plain static folder (out/) that any host can serve.
// Only `npm run dev` has a server, which keeps the saves in a folder on this computer: src/app/saves/route.dev.ts.
const nextConfig: NextConfig = {
  ...(process.env.NODE_ENV === "development" ? { pageExtensions: ["tsx", "ts", "dev.ts"] } : { output: "export" as const }),
  // Let a live playtest finish loading its workers while a new build is prepared.
  ...(process.env.BELL_PREVIEW === "1" && { distDir: "build/preview" }),
  turbopack: { root: __dirname, rules: { "globals.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } } },
};

export default nextConfig;
