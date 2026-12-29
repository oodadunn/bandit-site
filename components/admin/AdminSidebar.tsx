"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  Phone,
  FileSearch,
  Building2,
  BarChart3,
  Network,
  Image as ImageIcon,
  Map,
  ClipboardList,
  Package,
  Factory,
  FileSpreadsheet,
  BadgeDollarSign,
  LogOut,
  Menu,
  X,
  ChevronRight,
} from "lucide-react";
import {
  ADMIN_NAV_GROUPS,
  EMPTY_ADMIN_NAV_COUNTS,
  normalizeAdminNavCounts,
  type AdminNavCounts,
  type AdminNavItem,
} from "@/lib/admin-nav";

const NAV_ICONS: Record<string, React.ComponentType<{ size?: number; className?: string }>> = {
  Dashboard: LayoutDashboard,
  Orders: Package,
  "Purchase Orders": ClipboardList,
  Vendors: Factory,
  RFQs: FileSpreadsheet,
  Pricing: BadgeDollarSign,
  Accounts: Building2,
  Leads: Users,
  Calls: Phone,
  "Site Surveys": FileSearch,
  "Partner Network": Network,
  "Traffic & Analytics": BarChart3,
  "Blog & Images": ImageIcon,
  "GTM Roadmap": Map,
};

// Determine if an item is the current page. Works with both path-based and
// tab-based routes since dashboard tabs live at /admin/dashboard?tab=X.
function useIsActive() {
  const pathname = usePathname();
  const params = useSearchParams();
  const currentTab = params.get("tab") ?? "overview";
  return (item: AdminNavItem) => {
    const [itemPath] = item.href.split("?");
    if (item.matchTab) {
      if (pathname !== itemPath) return false;
      return currentTab === item.matchTab;
    }
    return pathname === itemPath || pathname.startsWith(`${itemPath}/`);
  };
}

function NavCountBadge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span
      className="shrink-0 min-w-[1.15rem] h-[18px] px-1.5 rounded-full text-[10px] font-bold tabular-nums inline-flex items-center justify-center leading-none"
      style={{
        backgroundColor: "var(--green-bg)",
        color: "var(--green-accent)",
        border: "1px solid var(--green-border)",
      }}
      aria-label={`${count} needing attention`}
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}

export default function AdminSidebar() {
  const router = useRouter();
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [counts, setCounts] = useState<AdminNavCounts>(EMPTY_ADMIN_NAV_COUNTS);
  const isActive = useIsActive();

  useEffect(() => {
    let cancelled = false;
    fetch("/api/admin/nav-counts", { credentials: "include" })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (cancelled || !data?.ok) return;
        setCounts(normalizeAdminNavCounts(data.counts));
      })
      .catch(() => {
        if (!cancelled) setCounts(EMPTY_ADMIN_NAV_COUNTS);
      });
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  const logout = async () => {
    try {
      await fetch("/api/admin/auth", { method: "DELETE" });
    } catch {}
    router.push("/admin");
  };

  return (
    <>
      {/* Mobile menu button */}
      <button
        type="button"
        onClick={() => setMobileOpen((o) => !o)}
        className="lg:hidden fixed top-4 left-4 z-40 p-2 rounded-lg bg-[#111] border border-white/10 text-white"
        aria-label="Toggle admin menu"
      >
        {mobileOpen ? <X size={20} /> : <Menu size={20} />}
      </button>

      {/* Mobile overlay */}
      {mobileOpen && (
        <div
          className="lg:hidden fixed inset-0 bg-black/60 z-30"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`
          fixed lg:sticky top-0 left-0 h-screen z-30 w-64 bg-[#0A0A0A] border-r border-white/8
          flex flex-col transition-transform duration-200
          ${mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"}
        `}
      >
        {/* Brand */}
        <div className="px-5 py-5 border-b border-white/8">
          <Link href="/admin/dashboard" className="flex items-center gap-2.5 group">
            <img src="/bandit-circle.png" alt="" className="w-8 h-8 rounded-full" />
            <div className="flex flex-col leading-tight">
              <span className="text-sm font-black text-white tracking-tight">BANDIT</span>
              <span className="text-[10px] text-gray-500 font-mono tracking-widest">ADMIN PORTAL</span>
            </div>
          </Link>
        </div>

        {/* Nav groups (div, not <nav>, because the parent admin layout has
            a CSS rule that hides all <nav> elements to suppress the public
            site nav). */}
        <div className="flex-1 overflow-y-auto py-4 px-3">
          {ADMIN_NAV_GROUPS.map((group) => (
            <div key={group.label} className="mb-5">
              <p className="px-3 text-[10px] font-bold text-gray-600 uppercase tracking-widest mb-2">
                {group.label}
              </p>
              <ul className="space-y-0.5">
                {group.items.map((item) => {
                  const active = isActive(item);
                  const Icon = NAV_ICONS[item.label] ?? LayoutDashboard;
                  const badgeCount = item.badge ? counts[item.badge] : 0;
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={() => setMobileOpen(false)}
                        className={`
                          flex items-center gap-2.5 px-3 py-2 rounded-md text-sm transition-colors
                          ${active
                            ? "bg-[#39FF14]/10 text-[#39FF14] font-semibold"
                            : "text-gray-400 hover:text-white hover:bg-white/5"}
                        `}
                      >
                        <Icon size={15} className="shrink-0" />
                        <span className="flex-1 truncate">{item.label}</span>
                        <NavCountBadge count={badgeCount} />
                        {active && <ChevronRight size={13} className="shrink-0" />}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>

        {/* Footer — logout */}
        <div className="px-3 pb-4 pt-3 border-t border-white/8">
          <button
            type="button"
            onClick={logout}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-sm text-gray-400 hover:text-red-400 hover:bg-red-500/5 transition-colors"
          >
            <LogOut size={15} />
            Log out
          </button>
          <p className="text-[10px] text-gray-600 px-3 pt-3">
            Bandit Wire · v{new Date().getFullYear()}
          </p>
        </div>
      </aside>
    </>
  );
}
