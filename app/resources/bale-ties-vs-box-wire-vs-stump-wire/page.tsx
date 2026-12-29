import type { Metadata } from "next";
import Link from "next/link";
import SeoPageShell from "@/components/SeoPageShell";
import { BALER_WIRE_MATRIX } from "@/lib/education";
import { techArticleJsonLd } from "@/lib/jsonld";
import { getSeoPage } from "@/lib/seo-pages";
import { BOX_WIRE, STUMP_SPOOLS } from "@/lib/wire-catalog";

const page = getSeoPage("/resources/bale-ties-vs-box-wire-vs-stump-wire")!;

export const metadata: Metadata = {
  title: page.title,
  description: page.description,
  alternates: { canonical: page.path },
};

export default function WireFormatComparisonPage() {
  return (
    <SeoPageShell
      page={page}
      crumbs={[
        { name: "Home", path: "/" },
        { name: "Guides", path: "/resources" },
        { name: page.h1, path: page.path },
      ]}
      jsonLd={[
        techArticleJsonLd({
          headline: page.h1,
          description: page.description,
          path: page.path,
          items: [
            { name: "Single-loop catalog", path: "/wire/order" },
            { name: "Stump / auto-tie wire", path: "/wire/stump" },
          ],
        }),
      ]}
      wide
    >
      <div className="overflow-x-auto rounded-xl border border-[#1F2937]">
        <table className="w-full text-sm">
          <caption className="sr-only">Wire format by baler type</caption>
          <thead>
            <tr className="bg-[#111] text-left text-gray-400">
              <th scope="col" className="px-4 py-3">Baler</th>
              <th scope="col" className="px-4 py-3">Format</th>
              <th scope="col" className="px-4 py-3">Typical gauge</th>
            </tr>
          </thead>
          <tbody>
            {BALER_WIRE_MATRIX.map((row) => (
              <tr key={row.baler} className="border-t border-white/5">
                <th scope="row" className="px-4 py-3 text-white">{row.baler}</th>
                <td className="px-4 py-3">{row.format}</td>
                <td className="px-4 py-3">{row.gauge}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2 className="text-2xl font-black text-white">Box and stump formats</h2>
      <ul className="list-disc pl-5 space-y-2">
        {BOX_WIRE.map((box) => (
          <li key={box.id}>{box.name}: {box.weightLb} lb carton, {box.cartonsPerSkid} per skid</li>
        ))}
        {STUMP_SPOOLS.map((spool) => (
          <li key={spool.id}>
            {spool.name}: about {spool.weightLb} lb
            {spool.finish === "High Tensile" ? ", quote on request" : ", published spool pricing"}
          </li>
        ))}
      </ul>
      <p>
        Shop catalog ties on{" "}
        <Link href="/wire/order" className="text-[var(--green-accent)] underline">the single-loop catalog</Link>
        {" "}or request stump and box wire on{" "}
        <Link href="/wire/stump" className="text-[var(--green-accent)] underline">the stump wire page</Link>.
      </p>
    </SeoPageShell>
  );
}
