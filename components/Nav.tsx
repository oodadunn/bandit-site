"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Menu, X, Phone } from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";
import { BRAND } from "@/lib/brand";

const DESKTOP_LINKS = [
  { label: "Shop Wire", href: "/wire" },
  { label: "Find My Wire", href: "/wire/find-my-wire" },
  { label: "Guides", href: "/resources" },
  { label: "Equipment", href: "/equipment" },
];

const MOBILE_LINKS = [
  ...DESKTOP_LINKS,
  { label: "Quick Reorder", href: "/reorder" },
  { label: "Get a Quote", href: "/quote" },
  { label: "Services", href: "/services" },
  { label: "About", href: "/about" },
  { label: "FAQ", href: "/faq" },
  { label: "Contact", href: "/contact" },
  { label: "Vendor Portal", href: "/vendors" },
  { label: "Privacy", href: "/privacy" },
  { label: "Terms", href: "/terms" },
];

export default function Nav() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={`site-header fixed top-0 left-0 right-0 z-50 bg-[var(--bg-nav)] backdrop-blur-sm border-b border-[var(--border-default)] ${
        scrolled ? "is-scrolled" : ""
      }`}
    >
      <div className="container-site">
        <div className="flex items-center justify-between h-16 min-w-0 gap-6">
          <Link href="/" className="flex items-center gap-2.5 group min-w-0 shrink-0">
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

          <nav className="hidden lg:flex items-center justify-center gap-6 xl:gap-8 min-w-0">
            {DESKTOP_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="nav-link whitespace-nowrap text-[12px] font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <div className="hidden lg:flex items-center gap-5 shrink-0">
            <Link
              href="/quote"
              className="nav-link whitespace-nowrap text-[12px] font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)] hover:text-[var(--green-accent)] transition-colors"
            >
              Get a Quote
            </Link>
            <Link href="/reorder" className="btn-primary text-xs px-4 py-2 whitespace-nowrap">
              Quick Reorder
              <span className="btn-arrow-icon" aria-hidden>
                →
              </span>
            </Link>
          </div>

          <button
            onClick={() => setOpen(!open)}
            className="lg:hidden inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg p-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
            aria-label="Toggle menu"
            aria-expanded={open}
          >
            {open ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>

      {open && (
        <div className="lg:hidden max-h-[calc(100dvh-4rem)] overflow-y-auto bg-[var(--bg-primary)] border-t border-[var(--border-default)] px-4 py-3 space-y-1">
          {MOBILE_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={() => setOpen(false)}
              className="flex min-h-[44px] items-center px-3 py-2 text-base text-[var(--text-secondary)] hover:text-[var(--text-primary)] font-medium rounded-lg hover:bg-black/5 transition-colors"
            >
              {link.label}
            </Link>
          ))}
          <div className="pt-3 flex flex-col gap-2">
            <div className="flex min-h-[44px] items-center justify-between px-3 py-2">
              <span className="text-sm text-[var(--text-secondary)]">Theme</span>
              <ThemeToggle />
            </div>
            <a href={`tel:${BRAND.phoneTel}`} className="btn-secondary min-h-[44px] text-sm">
              <Phone size={16} /> Call Us Now
            </a>
            <Link href="/reorder" onClick={() => setOpen(false)} className="btn-primary min-h-[44px] text-sm">
              Quick Reorder
              <span className="btn-arrow-icon" aria-hidden>
                →
              </span>
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
