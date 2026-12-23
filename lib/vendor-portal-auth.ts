/**
 * Passwordless Vendor Portal accounts.
 * Mirrors customer Sales Order checkout: Supabase Auth Admin createUser + magic link.
 * Never collect a vendor password on /vendors/apply.
 */
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { getSiteBaseUrl } from "@/lib/stripe";
import { sendEmail, wrapEmailHtml, escapeHtml } from "@/lib/email";
import { findCustomerAccountByEmail } from "@/lib/account-auth";
import { listAllVendors, type VendorRecord } from "@/lib/purchase-orders";
import { saveVendorAuthUserId } from "@/lib/vendor-onboarding";
import { VENDOR_PORTAL_LOGIN_PATH, VENDOR_PORTAL_PATH } from "@/lib/vendor-onboarding-shared";

function supabaseConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim());
}

export function vendorPortalCallbackUrl(): string {
  return `${getSiteBaseUrl()}/vendor/callback`;
}

export function vendorPortalUrl(): string {
  return `${getSiteBaseUrl()}${VENDOR_PORTAL_PATH}`;
}

export function vendorPortalLoginUrl(email?: string | null): string {
  const base = `${getSiteBaseUrl()}${VENDOR_PORTAL_LOGIN_PATH}`;
  if (!email?.trim()) return base;
  return `${base}?email=${encodeURIComponent(email.trim().toLowerCase())}`;
}

export async function findVendorForAuthUser(input: {
  userId?: string | null;
  email?: string | null;
}): Promise<VendorRecord | null> {
  const userId = input.userId?.trim() || "";
  const email = input.email?.trim().toLowerCase() || "";
  const vendors = await listAllVendors();
  if (userId) {
    const byAuth = vendors.find((vendor) => vendor.auth_user_id === userId);
    if (byAuth) return byAuth;
  }
  if (!email) return null;
  return (
    vendors.find((vendor) => vendor.email?.trim().toLowerCase() === email) ??
    vendors.find((vendor) => vendor.remit_email?.trim().toLowerCase() === email) ??
    null
  );
}

export async function ensureVendorPortalAccount(vendor: VendorRecord): Promise<VendorRecord> {
  const email = vendor.email?.trim().toLowerCase() || "";
  if (!email.includes("@")) return vendor;
  if (!supabaseConfigured()) return vendor;

  const admin = getSupabaseAdmin();
  let userId = vendor.auth_user_id;
  const existing = await findCustomerAccountByEmail(email);
  if (existing) {
    userId = existing.id;
    const current = await admin.auth.admin.getUserById(existing.id);
    const metadata = {
      ...(current.data.user?.user_metadata ?? {}),
      role: "vendor",
      vendor_id: vendor.id,
      company_name: vendor.name,
    };
    await admin.auth.admin.updateUserById(existing.id, { user_metadata: metadata }).catch((error) => {
      console.error("vendor portal metadata update failed", error);
    });
  } else {
    const { data, error } = await admin.auth.admin.createUser({
      email,
      email_confirm: true,
      user_metadata: {
        role: "vendor",
        vendor_id: vendor.id,
        company_name: vendor.name,
      },
    });
    if (error) {
      const raced = await findCustomerAccountByEmail(email);
      if (!raced) {
        console.error("vendor portal account create failed", error);
        return vendor;
      }
      userId = raced.id;
    } else {
      userId = data.user?.id ?? null;
    }
  }

  if (!userId) return vendor;
  if (vendor.auth_user_id === userId) return vendor;
  return saveVendorAuthUserId(vendor, userId);
}

export async function sendVendorPortalMagicLink(emailInput: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const email = emailInput.trim().toLowerCase();
  if (!email.includes("@")) return { ok: false, error: "Enter a valid email address." };
  if (!supabaseConfigured()) {
    return { ok: false, error: "Vendor Portal sign-in is not configured on this environment yet." };
  }

  const vendor = await findVendorForAuthUser({ email });
  if (!vendor) {
    return { ok: true };
  }

  try {
    await ensureVendorPortalAccount(vendor);
    const admin = getSupabaseAdmin();
    const { data, error } = await admin.auth.admin.generateLink({
      type: "magiclink",
      email,
      options: {
        redirectTo: vendorPortalCallbackUrl(),
        data: {
          role: "vendor",
          vendor_id: vendor.id,
          company_name: vendor.name,
        },
      },
    });
    if (error || !data.properties?.action_link) {
      return { ok: false, error: error?.message || "Unable to create a sign-in link." };
    }

    const actionLink = data.properties.action_link;
    const greeting = vendor.contact_name?.trim() || vendor.name;
    const sent = await sendEmail({
      to: email,
      from: "Bandit Wire <orders@banditwire.com>",
      replyTo: "jason@banditwire.com",
      subject: "Your Bandit Wire Vendor Portal sign-in link",
      text: [
        `Hi ${greeting},`,
        "",
        "Use this 1-click link to open your Bandit Wire Vendor Portal:",
        actionLink,
        "",
        "Bandit Wire LLC",
      ].join("\n"),
      html: wrapEmailHtml(
        "Your Vendor Portal sign-in link",
        `<p>Hi ${escapeHtml(greeting)},</p>
         <p>Use this 1-click link to open your Bandit Wire Vendor Portal.</p>`,
        { cta: { href: actionLink, label: "Open Your Vendor Portal" } }
      ),
      tags: ["vendor-portal-magic-link"],
    });
    if (!sent.ok) return { ok: false, error: sent.error || "Unable to send the sign-in email." };
    return { ok: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to send the sign-in link.";
    if (/fetch failed|ENOTFOUND|placeholder/i.test(message)) {
      return { ok: false, error: "Vendor Portal sign-in is not configured on this environment yet." };
    }
    return { ok: false, error: message };
  }
}

export async function getVendorPortalUser(accessToken: string | null | undefined) {
  const token = accessToken?.trim();
  if (!token || !supabaseConfigured()) return null;
  try {
    const { data, error } = await getSupabaseAdmin().auth.getUser(token);
    if (error || !data.user?.email) return null;
    return data.user;
  } catch {
    return null;
  }
}
