import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import WireCatalog from "@/components/WireCatalog";
import { BALER_SIZES, getBalerSize, matchTiesForBaler, type BalerSizeId } from "@/lib/baler-match";

export function generateStaticParams() {
  return BALER_SIZES.map((b) => ({ size: b.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ size: string }> }): Promise<Metadata> {
  const { size } = await params;
  const baler = getBalerSize(size);
  if (!baler) return { title: "Baler size not found" };
  return {
    title: `${baler.label} Vertical Baler Wire`,
    description: baler.summary,
    alternates: { canonical: `/wire/by-baler/${baler.id}` },
  };
}

export default async function BalerSizePage({ params }: { params: Promise<{ size: string }> }) {
  const { size } = await params;
  const baler = getBalerSize(size);
  if (!baler) notFound();
  const matches = matchTiesForBaler(baler.id as BalerSizeId);

  return (
    <div className="bg-[#0A0A0A] py-16">
      <div className="container-site">
        <div className="badge-green mb-4">{baler.label} vertical baler</div>
        <h1 className="text-4xl font-black text-white mb-3">{baler.title}</h1>
        <p className="text-gray-400 max-w-2xl mb-3">{baler.summary}</p>
        <p className="text-sm text-gray-500 mb-8">{baler.notes}</p>
        <p className="text-sm text-gray-400 mb-6">{matches.length} likely single-loop matches. Filter further if you already know gauge or length.</p>
        <WireCatalog skus={matches} />
        <div className="mt-8">
          <Link href={`/wire/order`} className="btn-ghost-green">Browse the full catalog</Link>
        </div>
      </div>
    </div>
  );
}
