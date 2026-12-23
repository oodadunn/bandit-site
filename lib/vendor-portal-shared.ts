export type VendorPortalPurchaseOrder = {
  id: string;
  po_number: string;
  order_date: string;
  ship_to: string;
  line_items: Array<{ sku: string; description: string; quantity: number; line_total_cents: number }>;
  total_cents: number;
  payment_status: string;
  due_date: string | null;
  tracking: {
    open: boolean;
    closed_message: string | null;
    carrier_name: string | null;
    pro_bol_number: string | null;
    tracking_url: string | null;
    ship_date: string | null;
  } | null;
};

export type VendorPortalView = {
  vendor: {
    id: string;
    company_name: string;
    dba_name: string | null;
    contact_name: string | null;
    email: string | null;
    phone: string | null;
    remit_email: string | null;
    payment_terms: string;
    remittance_method: string;
    warehouse_zips: string[];
    lead_time_days: number | null;
    product_lines: string[];
    onboarding_status: "pending" | "approved" | "rejected";
  };
  purchase_orders: VendorPortalPurchaseOrder[];
};
