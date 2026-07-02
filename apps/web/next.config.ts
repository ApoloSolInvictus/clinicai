import type { NextConfig } from "next";
import path from "node:path";
import { fileURLToPath } from "node:url";

const configDir = path.dirname(fileURLToPath(import.meta.url));
const socialPreviewBots =
  /WhatsApp|WhatsAppBot|facebookexternalhit|Facebot|Twitterbot|Slackbot|TelegramBot|LinkedInBot|Discordbot|SkypeUriPreview|Googlebot|Bingbot/i;

const nextConfig: NextConfig = {
  outputFileTracingRoot: path.join(configDir, "../.."),
  htmlLimitedBots: socialPreviewBots
};

export default nextConfig;
