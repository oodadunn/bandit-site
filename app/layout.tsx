import type { Metadata } from "next";
import { headers } from "next/headers";
import { unstable_noStore as noStore } from "next/cache";
import { Barlow, Barlow_Condensed } from "next/font/google";
import Script from "next/script";
import "./globals.css";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import FvWireChrome from "@/components/FvWireChrome";
import { BRAND } from "@/lib/brand";
import RetailPricingProvider from "@/components/RetailPricingProvider";
import { ensurePublishedRetailRates } from "@/lib/published-retail";
import { getFallbackRetailSnapshot } from "@/lib/pricing";
import { organizationJsonLd, websiteJsonLd } from "@/lib/jsonld";
import { FV_WIRE_BRAND, isFvWireHost, requestHostFromHeaders, rfqTokenFromPath } from "@/lib/fvwire-host";
import { lookupRfqBrandByPublicToken } from "@/lib/one-off-rfq";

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

const BANDIT_METADATA: Metadata = {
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

async function resolveFvWireBrand(pathname: string, host: string): Promise<boolean> {
  if (isFvWireHost(host) || pathname.startsWith("/fvwire-private")) return true;
  const parsed = rfqTokenFromPath(pathname);
  if (!parsed) return false;
  try {
    return (await lookupRfqBrandByPublicToken(parsed.token)) === "fvwire";
  } catch {
    return false;
  }
}

export async function generateMetadata(): Promise<Metadata> {
  noStore();
  const headerStore = await headers();
  const pathname = headerStore.get("x-bandit-pathname") || "";
  const host = requestHostFromHeaders(headerStore);
  if (await resolveFvWireBrand(pathname, host)) {
    return {
      metadataBase: new URL(FV_WIRE_BRAND.siteUrl),
      title: {
        default: "FV Wire",
        template: "%s | FV Wire",
      },
      description: "FV Wire private quote portal.",
      applicationName: "FV Wire",
      icons: { icon: FV_WIRE_BRAND.logoSrc },
      openGraph: {
        siteName: FV_WIRE_BRAND.name,
        type: "website",
        locale: "en_US",
        url: FV_WIRE_BRAND.siteUrl,
        title: "FV Wire",
        description: "FV Wire private quote portal.",
      },
      robots: { index: false, follow: false },
    };
  }
  return BANDIT_METADATA;
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  noStore();
  const headerStore = await headers();
  const pathname = headerStore.get("x-bandit-pathname") || "";
  const host = requestHostFromHeaders(headerStore);
  const fvWire = await resolveFvWireBrand(pathname, host);
  const hidePublishedRetail =
    pathname.startsWith("/vendor") || pathname.startsWith("/vendors/pricing") || pathname.startsWith("/admin/pricing");
  const hidePublicChrome =
    fvWire ||
    pathname.startsWith("/orders/so") ||
    pathname.startsWith("/vendor-rfq") ||
    pathname.startsWith("/vendors/apply") ||
    pathname.startsWith("/vendors/pricing") ||
    pathname.startsWith("/vendors/rfq") ||
    pathname.startsWith("/rfq/") ||
    pathname === "/vendor" ||
    pathname.startsWith("/vendor/login") ||
    pathname.startsWith("/vendor/callback");
  const hideRetailProvider =
    fvWire || pathname.startsWith("/vendor-rfq") || pathname.startsWith("/vendors/pricing") || pathname.startsWith("/rfq/");
  const retailSnapshot = hidePublishedRetail || fvWire ? getFallbackRetailSnapshot() : await ensurePublishedRetailRates();
  return (
    <html lang="en" className={`${barlow.variable} ${barlowCondensed.variable}${fvWire ? " light" : ""}`} suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: fvWire
              ? `(function(){try{document.documentElement.classList.add('light')}catch(e){}})();`
              : `(function(){try{var t=localStorage.getItem('bandit-theme');if(t!=='dark')document.documentElement.classList.add('light')}catch(e){document.documentElement.classList.add('light')}})();`,
          }}
        />
        {!hidePublicChrome && (
          <>
            <script
              type="application/ld+json"
              dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd()) }}
            />
            <script
              type="application/ld+json"
              dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteJsonLd()) }}
            />
          </>
        )}
      </head>
      <body className={`${barlow.className} antialiased`}>
        {fvWire ? (
          <FvWireChrome>{children}</FvWireChrome>
        ) : hideRetailProvider ? (
          <>
            {!hidePublicChrome && <Nav />}
            <main className={hidePublicChrome ? "" : "pt-16"}>{children}</main>
            {!hidePublicChrome && <Footer />}
          </>
        ) : (
          <RetailPricingProvider snapshot={retailSnapshot}>
            {!hidePublicChrome && <Nav />}
            <main className={hidePublicChrome ? "" : "pt-16"}>{children}</main>
            {!hidePublicChrome && <Footer />}
          </RetailPricingProvider>
        )}
        {!hidePublicChrome && (
          <div dangerouslySetInnerHTML={{ __html: '<elevenlabs-convai agent-id="agent_4701kndtkt4cer3tpb4333c9ytmc"></elevenlabs-convai>' }} />
        )}
        {!fvWire && (
          <>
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
          </>
        )}
      </body>
    </html>
  );
}
