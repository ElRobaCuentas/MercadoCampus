import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  agentRules: false,

  logging: {
    incomingRequests: { ignore: [/^\/auth\/callback(?:[/?]|$)/] },
  },

  experimental: {
    agentUpgrade: false,
    agentFeedback: false,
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
