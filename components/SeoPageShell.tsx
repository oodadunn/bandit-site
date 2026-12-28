import Link from "next/link";
import JsonLd from "@/components/JsonLd";
import FaqList from "@/components/FaqList";
import { breadcrumbJsonLd, faqJsonLd } from "@/lib/jsonld";
import type { SeoPage } from "@/lib/seo-pages";

export default function SeoPageShell({
  page,
  crumbs,
  jsonLd,
  wide = false,
  children,
}: {
  page: SeoPage;
  crumbs: { name: string; path: string }[];
  jsonLd?: unknown[];
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-[var(--bg-primary)] py-16">
      <JsonLd data={breadcrumbJsonLd(crumbs)} />
      {jsonLd?.map((data, index) => (
        <JsonLd key={index} data={data} />
      ))}
      {page.faqs.length > 0 && <JsonLd data={faqJsonLd(page.faqs)} />}
      <div className={`container-site ${wide ? "max-w-6xl" : "max-w-4xl"}`}>
        <nav className="text-sm text-[var(--text-tertiary)] mb-4" aria-label="Breadcrumb">
          {crumbs.map((crumb, index) => (
            <span key={crumb.path}>
              {index > 0 && <span className="mx-2">/</span>}
              {index === crumbs.length - 1 ? (
                <span className="text-[var(--text-secondary)]">{crumb.name}</span>
              ) : (
                <Link href={crumb.path} className="hover:text-[var(--green-accent)]">
                  {crumb.name}
                </Link>
              )}
            </span>
          ))}
        </nav>
        <h1 className="font-display text-4xl text-[var(--text-primary)] mb-4">{page.h1}</h1>
        <section className="card-dark mb-8" aria-labelledby="direct-answer">
          <h2 id="direct-answer" className="text-sm font-semibold uppercase tracking-wider text-[var(--green-accent)] mb-2">
            Direct answer
          </h2>
          <p className="text-[var(--text-primary)] leading-relaxed">{page.directAnswer}</p>
        </section>
        <div className="space-y-6 text-[var(--text-secondary)] leading-relaxed">{children}</div>
        {page.faqs.length > 0 && (
          <div className="mt-12">
            <h2 className="text-2xl font-black text-white mb-4">Frequently asked questions</h2>
            <FaqList faqs={page.faqs} />
          </div>
        )}
        {page.related.length > 0 && (
          <div className="mt-10">
            <h2 className="text-lg font-bold text-white mb-3">Related pages</h2>
            <ul className="flex flex-wrap gap-3">
              {page.related.map((item) => (
                <li key={item.href}>
                  <Link href={item.href} className="btn-secondary text-sm">
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="mt-10 flex flex-wrap gap-3">
          <Link href="/wire/order" className="btn-primary">
            Shop matching wire
          </Link>
          <Link href="/quote" className="btn-secondary">
            Request a freight-included quote
          </Link>
        </div>
      </div>
    </div>
  );
}
