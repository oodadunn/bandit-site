import type { Metadata } from "next";
import { headers } from "next/headers";
import { unstable_noStore as noStore } from "next/cache";
import { Barlow, Barlow_Condensed } from "next/font/google";
import Script from "next/script";
import "./globals.css";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import { BRAND } from "@/lib/brand";
import RetailPricingProvider from "@/components/RetailPricingProvider";
import { ensurePublishedRetailRates } from "@/lib/published-retail";
import { getFallbackRetailSnapshot } from "@/lib/pricing";

const barlow = Barlow({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-barlow",
  display: "swap",
});

const barlowCondensed = Barlow_Condensed({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-barlow-condensed",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(BRAND.siteUrl),
  title: {
    default: "Bandit Wire — Single-Loop Bale Ties & Recurring Delivery",
    template: "%s | Bandit Wire",
  },
  description:
    "Shop galvanized single-loop bale ties by gauge, length, or baler size. Quick reorder and auto-delivery for existing customers. Bandit Wire LLC.",
  keywords: [
    "bale ties", "single loop bale ties", "baling wire", "galvanized bale ties",
    "stump wire", "auto-tie wire", "60x30 baler wire", "72x30 baler wire",
  ],
  alternates: { canonical: "/" },
  openGraph: {
    siteName: BRAND.name,
    type: "website",
    locale: "en_US",
    url: BRAND.siteUrl,
    title: "Bandit Wire — Single-Loop Bale Ties & Recurring Delivery",
    description: "Find the right bale ties fast. Reorder or set recurring delivery in a few clicks.",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true },
  },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  noStore();
  const pathname = (await headers()).get("x-bandit-pathname") || "";
  const hidePublishedRetail = pathname.startsWith("/vendor") || pathname.startsWith("/admin/pricing");
  const retailSnapshot = hidePublishedRetail ? getFallbackRetailSnapshot() : await ensurePublishedRetailRates();
  return (
    <html lang="en" className={`${barlow.variable} ${barlowCondensed.variable}`} suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('bandit-theme');if(t!=='dark')document.documentElement.classList.add('light')}catch(e){document.documentElement.classList.add('light')}})();`,
          }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "Organization",
              "@id": `${BRAND.siteUrl}/#organization`,
              name: BRAND.name,
              legalName: BRAND.legalName,
              description: BRAND.tagline,
              url: BRAND.siteUrl,
              telephone: BRAND.phoneTel,
              email: BRAND.email,
              areaServed: "United States",
              logo: `${BRAND.siteUrl}/bandit-circle.png`,
              contactPoint: {
                "@type": "ContactPoint",
                telephone: BRAND.phoneTel,
                email: BRAND.email,
                contactType: "sales",
              },
            }),
          }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "WebSite",
              name: BRAND.name,
              url: BRAND.siteUrl,
            }),
          }}
        />
      </head>
      <body className={`${barlow.className} antialiased`}>
        <RetailPricingProvider snapshot={retailSnapshot}>
        <Nav />
        <main className="pt-16">{children}</main>
        <Footer />
        </RetailPricingProvider>
        <div dangerouslySetInnerHTML={{ __html: '<elevenlabs-convai agent-id="agent_4701kndtkt4cer3tpb4333c9ytmc"></elevenlabs-convai>' }} />
        <Script src="https://unpkg.com/@elevenlabs/convai-widget-embed" strategy="afterInteractive" />
        <Script
          src="https://www.googletagmanager.com/gtag/js?id=G-4BHC1SFHYB"
          strategy="afterInteractive"
        />
        <Script id="gtag-init" strategy="afterInteractive">
          {`window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('js', new Date());
            gtag('config', 'G-4BHC1SFHYB');`}
        </Script>
      </body>
    </html>
  );
}
