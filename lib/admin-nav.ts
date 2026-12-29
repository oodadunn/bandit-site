/**
 * Shared admin portal navigation. Desktop sidebar and the mobile drawer
 * both render this grouping so Order-to-Cash stays first after Overview.
 */

export type AdminNavBadgeKey = "orders" | "purchaseOrders" | "vendors";

export type AdminNavItem = {
  label: string;
  href: string;
  matchTab?: string;
  badge?: AdminNavBadgeKey;
};

export type AdminNavGroup = {
  label: string;
  items: AdminNavItem[];
};

export const ADMIN_NAV_GROUPS: AdminNavGroup[] = [
  {
    label: "Overview",
    items: [
      { label: "Dashboard", href: "/admin/dashboard?tab=overview", matchTab: "overview" },
    ],
  },
  {
    label: "Order-to-Cash",
    items: [
      { label: "Orders", href: "/admin/orders", badge: "orders" },
      { label: "Purchase Orders", href: "/admin/purchase-orders", badge: "purchaseOrders" },
      { label: "Vendors", href: "/admin/vendors", badge: "vendors" },
      { label: "RFQs", href: "/admin/rfqs" },
      { label: "Pricing", href: "/admin/pricing" },
    ],
  },
  {
    label: "Sales & Customers",
    items: [
      { label: "Accounts", href: "/admin/dashboard?tab=accounts", matchTab: "accounts" },
      { label: "Leads", href: "/admin/dashboard?tab=leads", matchTab: "leads" },
      { label: "Calls", href: "/admin/dashboard?tab=calls", matchTab: "calls" },
      { label: "Site Surveys", href: "/admin/dashboard?tab=surveys", matchTab: "surveys" },
    ],
  },
  {
    label: "Marketing & Growth",
    items: [
      { label: "Partner Network", href: "/admin/dashboard?tab=partners", matchTab: "partners" },
      { label: "Traffic & Analytics", href: "/admin/dashboard?tab=traffic", matchTab: "traffic" },
      { label: "Blog & Images", href: "/admin/blog" },
      { label: "GTM Roadmap", href: "/admin/roadmap" },
    ],
  },
];

export type AdminNavCounts = Record<AdminNavBadgeKey, number>;

export const EMPTY_ADMIN_NAV_COUNTS: AdminNavCounts = {
  orders: 0,
  purchaseOrders: 0,
  vendors: 0,
};

export function normalizeAdminNavCounts(value: unknown): AdminNavCounts {
  if (!value || typeof value !== "object") return { ...EMPTY_ADMIN_NAV_COUNTS };
  const record = value as Record<string, unknown>;
  const read = (key: keyof AdminNavCounts) => {
    const raw = record[key];
    const count = typeof raw === "number" ? raw : Number(raw);
    return Number.isFinite(count) && count > 0 ? Math.floor(count) : 0;
  };
  return {
    orders: read("orders"),
    purchaseOrders: read("purchaseOrders"),
    vendors: read("vendors"),
  };
}
