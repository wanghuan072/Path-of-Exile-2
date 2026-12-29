import fs from "node:fs";
import type { NextConfig } from "next";

const active = JSON.parse(fs.readFileSync("data/active.json", "utf8"));
const nextConfig: NextConfig = {
  // Public images are static assets. Server routes only need their metadata and the active catalogue.
  outputFileTracingExcludes: {
    "/*": [
      "./.local/**/*",
      "./proof/**/*",
      "./data/raw/**/*",
      "./data/audit/**/*",
      "./public/images/**/*",
      ...fs
        .readdirSync("data/releases")
        .filter((id) => id !== active.id)
        .map((id) => "./data/releases/" + id + "/**/*"),
    ],
  },
  outputFileTracingIncludes: {
    "/*": [
      "./data/artwork/*.json",
      "./data/game-*.json",
      "./data/tool-rules.json",
      "./data/market/tool-prices.json",
      "./data/market/tool-exchange.json",
      "./data/market/week.json.gz",
      "./data/market/exchange/*.json.gz",
      "./data/active.json",
      "./data/releases/" + active.id + "/catalog.json",
      "./data/releases/" + active.id + "/player-index.json",
      "./data/releases/" + active.id + "/routes.json",
      "./data/build-guides.local.json",
      "./data/gameplay-import.local.json",
    ],
  },
  experimental: {
    agentFeedback: true,
  },
  // Deliver complete document metadata before the body for every client.
  htmlLimitedBots: /.*/,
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
