import { MetadataRoute } from "next";
import { supabase } from "@/lib/supabase";
import { BRAND } from "@/lib/brand";
import { BOX_WIRE, STUMP_SPOOLS, WIRE_CATALOG } from "@/lib/wire-catalog";
import { BALER_SIZES } from "@/lib/baler-match";
import { GUIDES } from "@/lib/education";
import { REDIRECTED_BLOG_SLUGS, SEO_CONTENT_DATE, SEO_PAGES } from "@/lib/seo-pages";

const STATIC_LAST_MODIFIED = SEO_CONTENT_DATE;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = BRAND.siteUrl;
  const lastModified = STATIC_LAST_MODIFIED;

  const staticPages: MetadataRoute.Sitemap = [
    { url: baseUrl, lastModified, changeFrequency: "weekly", priority: 1 },
    { url: `${baseUrl}/wire`, lastModified, changeFrequency: "weekly", priority: 0.9 },
    { url: `${baseUrl}/wire/order`, lastModified, changeFrequency: "weekly", priority: 0.9 },
    { url: `${baseUrl}/wire/stump`, lastModified, changeFrequency: "weekly", priority: 0.8 },
    { url: `${baseUrl}/wire/box`, lastModified, changeFrequency: "weekly", priority: 0.8 },
    { url: `${baseUrl}/wire/by-baler`, lastModified, changeFrequency: "weekly", priority: 0.8 },
    { url: `${baseUrl}/wire/find-my-wire`, lastModified, changeFrequency: "monthly", priority: 0.7 },
    { url: `${baseUrl}/quote`, lastModified, changeFrequency: "monthly", priority: 0.9 },
    { url: `${baseUrl}/contact`, lastModified, changeFrequency: "monthly", priority: 0.7 },
    { url: `${baseUrl}/services`, lastModified, changeFrequency: "monthly", priority: 0.6 },
    { url: `${baseUrl}/services/baler-repair`, lastModified, changeFrequency: "monthly", priority: 0.6 },
    { url: `${baseUrl}/services/emergency-repair`, lastModified, changeFrequency: "monthly", priority: 0.5 },
    { url: `${baseUrl}/services/preventive-maintenance`, lastModified, changeFrequency: "monthly", priority: 0.5 },
    { url: `${baseUrl}/services/vertical-baler-repair`, lastModified, changeFrequency: "monthly", priority: 0.5 },
    { url: `${baseUrl}/services/horizontal-baler-repair`, lastModified, changeFrequency: "monthly", priority: 0.5 },
    { url: `${baseUrl}/equipment`, lastModified, changeFrequency: "monthly", priority: 0.6 },
    { url: `${baseUrl}/service-area`, lastModified, changeFrequency: "monthly", priority: 0.5 },
    { url: `${baseUrl}/partners`, lastModified, changeFrequency: "monthly", priority: 0.4 },
    { url: `${baseUrl}/materials`, lastModified, changeFrequency: "monthly", priority: 0.4 },
    { url: `${baseUrl}/balers`, lastModified, changeFrequency: "monthly", priority: 0.5 },
    { url: `${baseUrl}/blog`, lastModified, changeFrequency: "weekly", priority: 0.5 },
    { url: `${baseUrl}/about`, lastModified, changeFrequency: "monthly", priority: 0.4 },
    { url: `${baseUrl}/resources`, lastModified, changeFrequency: "monthly", priority: 0.7 },
    { url: `${baseUrl}/faq`, lastModified, changeFrequency: "monthly", priority: 0.7 },
    { url: `${baseUrl}/site-survey`, lastModified, changeFrequency: "monthly", priority: 0.4 },
    { url: `${baseUrl}/llm-info`, lastModified, changeFrequency: "monthly", priority: 0.5 },
    { url: `${baseUrl}/llms.txt`, lastModified, changeFrequency: "monthly", priority: 0.4 },
    { url: `${baseUrl}/llms-full.txt`, lastModified, changeFrequency: "monthly", priority: 0.4 },
    { url: `${baseUrl}/privacy`, lastModified, changeFrequency: "yearly", priority: 0.3 },
    { url: `${baseUrl}/terms`, lastModified, changeFrequency: "yearly", priority: 0.3 },
    { url: `${baseUrl}/resources/baler-repair-request-checklist`, lastModified, changeFrequency: "monthly", priority: 0.5 },
    ...GUIDES.filter((guide) => guide.href !== "/faq").map((guide) => ({
      url: `${baseUrl}${guide.href}`,
      lastModified,
      changeFrequency: "monthly" as const,
      priority: 0.6,
    })),
    ...SEO_PAGES.map((page) => ({
      url: `${baseUrl}${page.path}`,
      lastModified: page.lastModified,
      changeFrequency: page.changeFrequency,
      priority: page.priority,
    })),
  ];

  const skuPages: MetadataRoute.Sitemap = [
    ...WIRE_CATALOG.map((product) => ({
      url: `${baseUrl}/wire/products/${product.sku}`,
      lastModified,
      changeFrequency: "weekly" as const,
      priority: 0.6,
    })),
    ...BOX_WIRE.map((box) => ({
      url: `${baseUrl}/wire/products/${box.id}`,
      lastModified,
      changeFrequency: "weekly" as const,
      priority: 0.6,
    })),
    ...STUMP_SPOOLS.map((spool) => ({
      url: `${baseUrl}/wire/products/${spool.id}`,
      lastModified,
      changeFrequency: "weekly" as const,
      priority: 0.6,
    })),
  ];

  const balerPages: MetadataRoute.Sitemap = BALER_SIZES.map((baler) => ({
    url: `${baseUrl}/wire/by-baler/${baler.id}`,
    lastModified,
    changeFrequency: "weekly" as const,
    priority: 0.8,
  }));

  let blogPages: MetadataRoute.Sitemap = [];
  try {
    const { data } = await supabase
      .from("blog_posts")
      .select("slug, published_at")
      .eq("status", "published")
      .order("published_at", { ascending: false });
    blogPages = (data ?? [])
      .filter((post) => !REDIRECTED_BLOG_SLUGS.has(post.slug))
      .map((post) => ({
        url: `${baseUrl}/blog/${post.slug}`,
        lastModified: post.published_at ? post.published_at.slice(0, 10) : lastModified,
        changeFrequency: "monthly" as const,
        priority: 0.5,
      }));
  } catch {
    // Supabase unavailable at build time → ship the static pages only.
  }

  const seen = new Set<string>();
  return [...staticPages, ...skuPages, ...balerPages, ...blogPages].filter((entry) => {
    if (seen.has(entry.url)) return false;
    seen.add(entry.url);
    return true;
  });
}
