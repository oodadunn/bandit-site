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
      { source: "/resources/choose-bale-wire", destination: "/resources/wire-by-baler-type", permanent: true },
      { source: "/resources/plan-bale-wire-reorders", destination: "/resources/reorder-and-auto-delivery", permanent: true },
    ];
  },
};

export default nextConfig;
