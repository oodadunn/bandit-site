import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "**.supabase.co" },
      { protocol: "https", hostname: "media.graphassets.com" },
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "upload.wikimedia.org" },
    ],
  },
  async redirects() {
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: "banditrecycling.com" }],
        destination: "https://www.banditwire.com/:path*",
        permanent: true,
      },
      {
        source: "/:path*",
        has: [{ type: "host", value: "www.banditrecycling.com" }],
        destination: "https://www.banditwire.com/:path*",
        permanent: true,
      },
      {
        source: "/:path*",
        has: [{ type: "host", value: "banditwire.com" }],
        destination: "https://www.banditwire.com/:path*",
        permanent: true,
      },
      { source: "/wire/single-loop", destination: "/wire/order", permanent: true },
      { source: "/wire/catalog", destination: "/wire/order", permanent: true },
      { source: "/resources/plan-bale-wire-reorders", destination: "/resources/reorder-and-auto-delivery", permanent: true },
      { source: "/service-area/:state", destination: "/service-area", permanent: true },
      { source: "/blog/how-to-choose-bale-wire", destination: "/resources/choose-bale-wire", permanent: true },
      { source: "/blog/how-to-calculate-bale-wire-cost-per-bale", destination: "/tools/baling-wire-cost-per-bale", permanent: true },
      {
        source: "/blog/how-to-read-a-bale-wire-gauge-chart-1776088916338-0",
        destination: "/resources/wire-gauge-chart",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
