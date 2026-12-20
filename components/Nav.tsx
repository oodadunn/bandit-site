"use client";
import { useState } from "react";
import Link from "next/link";
import { Menu, X, Phone } from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";
import { BRAND } from "@/lib/brand";

const NAV_LINKS = [
  {
    label: "Shop Wire",
    href: "/wire",
    sub: [
      { label: "Single-Loop Bale Ties", href: "/wire/order" },
      { label: "Stump / Auto-Tie Wire", href: "/wire/stump" },
      { label: "Wire by Baler Size", href: "/wire/by-baler" },
      { label: "Find My Wire", href: "/wire/find-my-wire" },
    ],
  },
  { label: "Quick Reorder", href: "/reorder" },
  { label: "Guides", href: "/resources" },
  { label: "Get a Quote", href: "/quote" },
  {
    label: "Baler Services",
    href: "/services",
    secondary: true,
    sub: [
      { label: "Baler Sales & Leasing", href: "/equipment" },
      { label: "Baler Repair", href: "/services/baler-repair" },
      { label: "Preventive Maintenance", href: "/services/preventive-maintenance" },
    ],
  },
  { label: "Contact", href: "/contact" },
];

export default function Nav() {
  const [open, setOpen] = useState(false);
  const [activeDropdown, setActiveDropdown] = useState<string | null>(null);

  return (
    <header className="fixed top-0 left-0 right-0 z-50 bg-[var(--bg-nav)] backdrop-blur-sm border-b border-[var(--border-default)]">
      <div className="container-site">
        <div className="flex items-center justify-between h-16 min-w-0">
          <Link href="/" className="flex items-center gap-2.5 group min-w-0">
            <img
              src="/bandit-circle.png"
              alt="Bandit"
              width={32}
              height={32}
              className="w-8 h-8 rounded-full"
            />
            <div className="flex items-baseline gap-1.5 min-w-0">
              <span className="font-display text-xl text-[var(--text-primary)] tracking-[0.08em]">
                {BRAND.shortName}
              </span>
              <span className="text-[11px] text-[var(--text-tertiary)] uppercase tracking-[0.18em]">
                {BRAND.wordmark}
              </span>
            </div>
          </Link>

          <nav className="hidden lg:flex items-center gap-1">
            {NAV_LINKS.map((link) => (
              <div
                key={link.label}
                className="relative"
                onMouseEnter={() => link.sub && setActiveDropdown(link.label)}
                onMouseLeave={() => setActiveDropdown(null)}
              >
                <Link
                  href={link.href}
                  className={`px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] transition-colors rounded-md hover:bg-black/5 ${
                    link.secondary ? "text-[var(--text-tertiary)]" : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {link.label}
                </Link>
                {link.sub && activeDropdown === link.label && (
                  <div className="absolute top-full left-0 pt-2 w-60">
                    <div className="bg-[var(--bg-card)] border border-[var(--border-default)] rounded-xl p-2 shadow-lg">
                      {link.sub.map((s) => (
                        <Link
                          key={s.href}
                          href={s.href}
                          className="block px-3 py-2 text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-black/5 rounded-lg transition-colors"
                        >
                          {s.label}
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </nav>

          <div className="hidden xl:flex items-center gap-3">
            <a
              href={`tel:${BRAND.phoneTel}`}
              className="flex items-center gap-2 text-xs text-[var(--text-secondary)] hover:text-[var(--green-accent)] transition-colors"
            >
              <Phone size={14} />
              <span>{BRAND.phoneDisplay}</span>
            </a>
            <ThemeToggle size={14} />
            <Link href="/wire/order" className="btn-primary text-xs px-4 py-2">
              Shop Wire
            </Link>
          </div>

          <div className="hidden lg:flex xl:hidden items-center gap-2">
            <ThemeToggle size={14} />
            <Link href="/wire/order" className="btn-primary text-xs px-4 py-2">
              Shop Wire
            </Link>
          </div>

          <button
            onClick={() => setOpen(!open)}
            className="lg:hidden p-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
            aria-label="Toggle menu"
          >
            {open ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>

      {open && (
        <div className="lg:hidden bg-[var(--bg-primary)] border-t border-[var(--border-default)] px-4 py-4 space-y-1">
          {NAV_LINKS.map((link) => (
            <div key={link.label}>
              <Link
                href={link.href}
                onClick={() => setOpen(false)}
                className="block px-3 py-2 text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)] font-medium rounded-md hover:bg-black/5 transition-colors"
              >
                {link.label}
              </Link>
              {link.sub && (
                <div className="ml-4 mt-1 space-y-1">
                  {link.sub.map((s) => (
                    <Link
                      key={s.href}
                      href={s.href}
                      onClick={() => setOpen(false)}
                      className="block px-3 py-1.5 text-xs text-[var(--text-tertiary)] hover:text-[var(--text-primary)] rounded-md hover:bg-black/5 transition-colors"
                    >
                      {s.label}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          ))}
          <div className="pt-3 flex flex-col gap-2">
            <div className="flex items-center justify-between px-3 py-2">
              <span className="text-xs text-[var(--text-secondary)]">Theme</span>
              <ThemeToggle />
            </div>
            <a href={`tel:${BRAND.phoneTel}`} className="btn-secondary text-sm">
              <Phone size={14} /> Call Us Now
            </a>
            <Link href="/reorder" onClick={() => setOpen(false)} className="btn-ghost-green text-sm">
              Quick Reorder
            </Link>
            <Link href="/wire/order" onClick={() => setOpen(false)} className="btn-primary text-sm">
              Shop Wire
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
