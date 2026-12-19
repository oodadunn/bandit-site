import type { Metadata } from "next";
import QuoteForm from "@/components/QuoteForm";
import { BRAND } from "@/lib/brand";

export const metadata: Metadata = {
  title: "Contact Bandit Wire",
  description: "Call, email, or send a wire or baler request to Bandit Wire LLC.",
  alternates: { canonical: "/contact" },
};

export default function ContactPage() {
  return (
    <div className="bg-[#0A0A0A] py-16">
      <div className="container-site grid lg:grid-cols-2 gap-12">
        <div>
          <div className="badge-green mb-4">Contact</div>
          <h1 className="text-4xl font-black text-white mb-4">Talk to Bandit Wire</h1>
          <p className="text-gray-400 mb-8">Wire quotes, reorders, stump wire, and baler service requests.</p>
          <div className="space-y-4">
            <a href={`tel:${BRAND.phoneTel}`} className="block card-dark">
              <div className="text-xs text-[#39FF14] font-mono uppercase mb-1">Phone</div>
              <div className="text-2xl font-black text-white">{BRAND.phoneDisplay}</div>
            </a>
            <a href={`mailto:${BRAND.email}`} className="block card-dark">
              <div className="text-xs text-[#39FF14] font-mono uppercase mb-1">Email</div>
              <div className="text-lg font-bold text-white">{BRAND.email}</div>
            </a>
          </div>
        </div>
        <QuoteForm formType="wire_quote" title="Send a request" subtitle="We'll get back to you as quickly as we can." ctaLabel="Send request" />
      </div>
    </div>
  );
}
