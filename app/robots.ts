import { MetadataRoute } from "next";
import { BRAND } from "@/lib/brand";

const DISALLOW = ["/admin", "/admin/", "/api", "/api/", "/account", "/vendor", "/vendor-rfq", "/vendor-rfq/"];

export default function robots(): MetadataRoute.Robots {
  const aiAgents = [
    "Googlebot",
    "Bingbot",
    "OAI-SearchBot",
    "ChatGPT-User",
    "GPTBot",
    "PerplexityBot",
    "ClaudeBot",
    "Google-Extended",
  ];

  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: DISALLOW },
      ...aiAgents.map((userAgent) => ({
        userAgent,
        allow: "/",
        disallow: DISALLOW,
      })),
    ],
    sitemap: `${BRAND.siteUrl}/sitemap.xml`,
  };
}
