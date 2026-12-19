import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Bale Wire Guides",
  description: "Guides for choosing bale wire and planning reorders.",
  alternates: { canonical: "/resources" },
};

const GUIDES = [
  { href: "/resources/choose-bale-wire", title: "How to choose bale wire", desc: "Match format, gauge, and length to the baler and the material." },
  { href: "/resources/plan-bale-wire-reorders", title: "How to plan bale wire reorders", desc: "Turn bale counts into bundle quantities and a reorder cadence." },
  { href: "/wire/find-my-wire", title: "Find my wire", desc: "Search the 118-SKU catalog or start from baler size." },
];

export default function ResourcesPage() {
  return (
    <div className="bg-[#0A0A0A] py-16">
      <div className="container-site">
        <h1 className="text-4xl font-black text-white mb-8">Wire guides</h1>
        <div className="grid md:grid-cols-3 gap-4">
          {GUIDES.map((g) => (
            <Link key={g.href} href={g.href} className="card-dark">
              <h2 className="text-white font-bold mb-2">{g.title}</h2>
              <p className="text-sm text-gray-400">{g.desc}</p>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
