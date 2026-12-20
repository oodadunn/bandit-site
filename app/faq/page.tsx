import type { Metadata } from "next";
import FaqList from "@/components/FaqList";
import JsonLd from "@/components/JsonLd";
import { SITE_FAQS } from "@/lib/education";
import { breadcrumbJsonLd, faqJsonLd } from "@/lib/jsonld";

export const metadata: Metadata = {
  title: "Baling Wire FAQ",
  description: "Direct answers about bale tie length, gauge, finish, stump wire, gaylord counts, and recurring delivery.",
  alternates: { canonical: "/faq" },
};

export default function FaqPage() {
  return (
    <div className="bg-[var(--bg-primary)] py-16">
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "FAQ", path: "/faq" }])} />
      <JsonLd data={faqJsonLd(SITE_FAQS)} />
      <div className="container-site max-w-3xl">
        <h1 className="font-display text-4xl text-[var(--text-primary)] mb-8">Baling wire FAQ</h1>
        <FaqList faqs={SITE_FAQS} />
      </div>
    </div>
  );
}
