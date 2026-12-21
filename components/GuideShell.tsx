import Link from "next/link";
import JsonLd from "@/components/JsonLd";
import FaqList from "@/components/FaqList";
import { articleJsonLd, breadcrumbJsonLd, faqJsonLd } from "@/lib/jsonld";

export default function GuideShell({
  title,
  description,
  path,
  faqs,
  wide = false,
  children,
}: {
  title: string;
  description: string;
  path: string;
  faqs: { q: string; a: string }[];
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-[var(--bg-primary)] py-16">
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Guides", path: "/resources" }, { name: title, path }])} />
      <JsonLd data={articleJsonLd({ headline: title, description, path })} />
      {faqs.length > 0 && <JsonLd data={faqJsonLd(faqs)} />}
      <div className={`container-site ${wide ? "max-w-6xl" : "max-w-4xl"}`}>
        <div className="badge-green mb-4">Wire Guides</div>
        <h1 className="font-display text-4xl text-[var(--text-primary)] mb-4">{title}</h1>
        <p className="text-[var(--text-secondary)] mb-8">{description}</p>
        <div className="space-y-6 text-[var(--text-secondary)] leading-relaxed">{children}</div>
        {faqs.length > 0 && (
          <div className="mt-12">
            <h2 className="text-2xl font-black text-white mb-4">Direct answers</h2>
            <FaqList faqs={faqs} />
          </div>
        )}
        <div className="mt-10 flex flex-wrap gap-3">
          <Link href="/wire/order" className="btn-primary">Shop matching wire</Link>
          <Link href="/resources" className="btn-secondary">All guides</Link>
        </div>
      </div>
    </div>
  );
}
