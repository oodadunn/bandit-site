import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle, ChevronRight, MapPin, Package, Phone, Truck } from "lucide-react";
import HeroMascot from "@/components/HeroMascot";
import JsonLd from "@/components/JsonLd";
import { BRAND } from "@/lib/brand";
import { breadcrumbJsonLd, faqJsonLd } from "@/lib/jsonld";

export const metadata: Metadata = {
  title: "Nationwide Baling Wire Delivery",
  description:
    "Bandit Wire ships galvanized single-loop bale ties and quoted auto-tie wire nationwide by LTL freight. Request a freight-included quote for dock or liftgate delivery.",
  alternates: { canonical: "/service-area" },
};

const FAQS = [
  {
    q: "Does Bandit Wire ship to every state?",
    a: "Yes. Bandit Wire ships nationwide from regional warehouses by LTL freight. Quotes confirm delivered freight to the receiving address.",
  },
  {
    q: "How are baler service requests handled?",
    a: "This page covers nationwide wire delivery and how to request baler service. Service availability is confirmed when you submit the machine and site details.",
  },
  {
    q: "How do I get wire delivered?",
    a: "Choose catalog SKUs, then request a freight-included quote with the receiving address and whether the site has a dock or needs a liftgate.",
  },
];

export default function ServiceAreaPage() {
  return (
    <>
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Coverage", path: "/service-area" }])} />
      <JsonLd data={faqJsonLd(FAQS)} />
      <section className="relative min-h-[50vh] flex items-center bg-[#0A0A0A] overflow-hidden pt-24">
        <div className="container-site relative py-16">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div>
              <div className="badge-green mb-4">
                <span className="w-1.5 h-1.5 rounded-full bg-[#39FF14] mr-2" />
                Ships nationwide
              </div>
              <h1 className="text-5xl sm:text-6xl font-black text-white leading-tight mb-6 tracking-tight">
                Nationwide wire delivery
              </h1>
              <p className="text-xl text-gray-400 mb-8 leading-relaxed max-w-xl">
                Bandit Wire supplies galvanized single-loop bale ties and quoted box or stump wire across the United States. {BRAND.fulfillment}. Freight-included quotes confirm dock or liftgate delivery.
              </p>
              <div className="flex flex-wrap gap-3">
                <Link href="/quote" className="btn-primary">
                  Request a quote <ChevronRight size={16} />
                </Link>
                <Link href="/delivery" className="btn-secondary">
                  Delivery details
                </Link>
              </div>
            </div>
            <div className="hidden lg:flex justify-center items-center relative">
              <HeroMascot slug="service-area" className="relative w-full max-w-md mx-auto" />
            </div>
          </div>
        </div>
      </section>

      <section className="py-24 bg-[#050505]">
        <div className="container-site grid md:grid-cols-3 gap-4">
          {[
            { icon: Truck, title: "LTL freight", desc: "Quotes include delivered freight. Transit timing is confirmed on the quote." },
            { icon: Package, title: "Bundles or pallets", desc: "Single-loop wire has a 5-bundle minimum per SKU, or a full pallet at the gaylord count." },
            { icon: MapPin, title: "Receiving conditions", desc: "Tell us if the site has a dock-high door or needs a liftgate. Standard LTL liftgates commonly max out around 2,500 lb." },
          ].map((item) => (
            <div key={item.title} className="card-dark p-6">
              <item.icon size={24} className="text-[#39FF14] mb-4" />
              <h2 className="font-bold text-white mb-2">{item.title}</h2>
              <p className="text-sm text-gray-400">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="py-24 bg-[#0A0A0A]">
        <div className="container-site max-w-3xl">
          <h2 className="text-3xl font-black text-white mb-4">Baler service requests</h2>
          <p className="text-gray-400 mb-6 leading-relaxed">
            Bandit Wire also takes baler repair and maintenance requests. Submit the machine make, model, and site details. Availability and timing are confirmed after the request.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/services" className="btn-secondary">Service request pages</Link>
            <Link href="/resources/baler-repair-request-checklist" className="btn-ghost-green">Repair request checklist</Link>
          </div>
        </div>
      </section>

      <section className="py-20 bg-[#050505]">
        <div className="container-site max-w-3xl space-y-4">
          <h2 className="text-2xl font-black text-white mb-4">Coverage FAQ</h2>
          {FAQS.map((faq) => (
            <div key={faq.q} className="card-dark">
              <h3 className="text-white font-semibold mb-2">{faq.q}</h3>
              <p className="text-gray-400 text-sm leading-relaxed">{faq.a}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="py-16 bg-[#050505]">
        <div className="container-site text-center">
          <h2 className="text-3xl font-black text-white mb-4">Need wire delivered?</h2>
          <p className="text-gray-400 mb-8">Request a freight-included quote or call {BRAND.phoneDisplay}.</p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Link href="/quote" className="btn-primary">Get a quote</Link>
            <a href={`tel:${BRAND.phoneTel}`} className="btn-ghost-green">
              <Phone size={18} /> {BRAND.phoneDisplay}
            </a>
          </div>
          <p className="text-xs text-gray-500 mt-6 flex items-center justify-center gap-2">
            <CheckCircle size={14} className="text-[#39FF14]" /> {BRAND.fulfillment}
          </p>
        </div>
      </section>
    </>
  );
}
