import { MetadataRoute } from "next";
import { BRAND } from "@/lib/brand";

const DISALLOW = [
  "/admin",
  "/admin/",
  "/api",
  "/api/",
  "/account",
  "/account/",
  "/vendor$",
  "/vendor/",
  "/vendor-rfq",
  "/vendor-rfq/",
  "/vendor-tracking",
  "/vendor-tracking/",
  "/vendors/pricing",
  "/vendors/pricing/",
];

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
      { userAgent: "*", allow: ["/", "/vendors", "/vendors/"], disallow: DISALLOW },
      ...aiAgents.map((userAgent) => ({
        userAgent,
        allow: ["/", "/vendors", "/vendors/"],
        disallow: DISALLOW,
      })),
    ],
    sitemap: `${BRAND.siteUrl}/sitemap.xml`,
  };
}
