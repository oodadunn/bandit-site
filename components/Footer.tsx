import Link from "next/link";
import { Phone, Mail, MapPin } from "lucide-react";
import { BRAND } from "@/lib/brand";

const WIRE = [
  { label: "Single-Loop Bale Ties", href: "/wire/order" },
  { label: "Stump / Auto-Tie Wire", href: "/wire/stump" },
  { label: "Auto-Tie Box Wire", href: "/wire/box" },
  { label: "Wire by Baler Size", href: "/wire/by-baler" },
  { label: "OEM Compatibility", href: "/resources/oem-baler-compatibility" },
  { label: "Quick Reorder & Auto-Delivery", href: "/reorder" },
  { label: "Find My Wire", href: "/wire/find-my-wire" },
  { label: "Wire by Gauge", href: "/wire/gauge/14-gauge" },
  { label: "Industries", href: "/industries" },
  { label: "Delivery & Freight", href: "/delivery" },
  { label: "Cost per Bale", href: "/tools/baling-wire-cost-per-bale" },
  { label: "Wire Guides", href: "/resources" },
  { label: "FAQ", href: "/faq" },
];

const SECONDARY = [
  { label: "Equipment", href: "/equipment" },
  { label: "Services", href: "/services" },
  { label: "Baler Repair", href: "/services/baler-repair" },
  { label: "Get a Quote", href: "/quote" },
  { label: "Contact", href: "/contact" },
  { label: "About", href: "/about" },
  { label: "Vendor Portal", href: "/vendor" },
  { label: "Vendor Setup Packet", href: "/vendors/apply" },
  { label: "Facts for AI assistants", href: "/llm-info" },
];

export default function Footer() {
  return (
    <footer className="bg-[var(--bg-secondary)] border-t border-[var(--border-default)] mt-24">
      <div className="container-site py-16">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10">
          <div>
            <Link href="/" className="inline-flex items-center gap-2.5 mb-4 group">
              <img
                src="/bandit-circle.png"
                alt="Bandit"
                width={36}
                height={36}
                className="w-9 h-9 rounded-full"
              />
              <div>
                <div className="font-display text-2xl text-[var(--text-primary)] leading-none">BANDIT</div>
                <div className="text-xs text-[var(--text-tertiary)] uppercase tracking-[0.18em] leading-tight">WIRE</div>
              </div>
            </Link>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed mb-4">
              {BRAND.legalName}. Galvanized single-loop bale ties, stump wire, and recurring delivery for baling operations.
            </p>
            <div className="inline-flex items-center gap-2.5">
              <span className="inline-block h-[2px] w-5 bg-[var(--green-accent)]" />
              <span className="text-xs uppercase tracking-[0.16em] text-[var(--text-primary)] font-semibold">Nationwide wire supply</span>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-[var(--text-primary)] uppercase tracking-wider mb-4">Shop Wire</h3>
            <ul className="space-y-2">
              {WIRE.map((s) => (
                <li key={s.href}>
                  <Link href={s.href} className="text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors">
                    {s.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-[var(--text-primary)] uppercase tracking-wider mb-4">More</h3>
            <ul className="space-y-2">
              {SECONDARY.map((s) => (
                <li key={s.href}>
                  <Link href={s.href} className="text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors">
                    {s.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-[var(--text-primary)] uppercase tracking-wider mb-4">Contact</h3>
            <ul className="space-y-3">
              <li>
                <a href={`tel:${BRAND.phoneTel}`} className="flex items-center gap-2 text-sm text-[var(--text-secondary)] hover:text-[var(--green-accent)] transition-colors">
                  <Phone size={14} />
                  <span>{BRAND.phoneDisplay}</span>
                </a>
              </li>
              <li>
                <a href={`mailto:${BRAND.email}`} className="flex items-center gap-2 text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors">
                  <Mail size={14} />
                  {BRAND.email}
                </a>
              </li>
              <li>
                <div className="flex items-start gap-2 text-sm text-[var(--text-secondary)]">
                  <MapPin size={14} className="mt-0.5 shrink-0" />
                  <span>{BRAND.fulfillment}</span>
                </div>
              </li>
            </ul>
            <div className="mt-6">
              <Link href="/quote" className="btn-primary text-xs px-4 py-2 w-full justify-center">
                Get a Quote
                <span className="btn-arrow-icon" aria-hidden>
                  →
                </span>
              </Link>
            </div>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-[var(--border-default)] flex flex-col sm:flex-row items-center justify-between gap-3">
          <p className="text-xs text-[var(--text-tertiary)]">
            © {new Date().getFullYear()} {BRAND.legalName}. All rights reserved.
          </p>
          <div className="flex items-center gap-4">
            <Link href="/privacy" className="text-xs text-[var(--text-tertiary)] hover:text-[var(--text-secondary)] transition-colors">Privacy Policy</Link>
            <Link href="/terms" className="text-xs text-[var(--text-tertiary)] hover:text-[var(--text-secondary)] transition-colors">Terms of Service</Link>
            <Link href="/sitemap.xml" className="text-xs text-[var(--text-tertiary)] hover:text-[var(--text-secondary)] transition-colors">Sitemap</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
