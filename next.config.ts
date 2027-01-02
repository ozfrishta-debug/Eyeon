import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  outputFileTracingIncludes: {
    "/api/places": ["./data/israel-places.json"],
    "/api/places/search": ["./data/israel-places.json"],
  },
};

export default nextConfig;
