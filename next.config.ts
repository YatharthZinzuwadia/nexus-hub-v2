import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // three/drei ship modern ESM; let Next tree-shake their barrel files
  experimental: {
    optimizePackageImports: ["lucide-react", "@react-three/drei", "motion"],
  },
  async redirects() {
    return [
      // The old placeholder route became the Agents screen
      { source: "/automation", destination: "/agents", permanent: true },
    ];
  },
};

export default nextConfig;
