/**
 * A2P 10DLC / CTIA SMS consent copy and helpers.
 * Consent is optional and never required to submit a form.
 * Persist via existing notes fields — do not add sms_opt_in to Supabase inserts
 * unless a matching column already exists.
 */

export const SMS_OPT_IN_LABEL =
  "I agree to receive SMS text messages from Bandit Wire LLC regarding quotes, orders, delivery updates, and customer support. Message frequency varies. Msg & data rates may apply. Reply STOP to opt out or HELP for help.";

export const SMS_PRIVACY_NON_SHARING_CLAUSE =
  "No mobile information, phone numbers, or SMS opt-in consent data will be shared with third parties or affiliates for marketing or promotional purposes. Information sharing to subcontractors in support services, such as customer service or delivery notifications, is permitted. All other use case categories exclude text messaging originator opt-in data and consent; this information will not be shared with any third parties.";

export const SMS_SUPPORT_EMAIL = "support@banditwire.com";
export const SMS_SUPPORT_PHONE = "+1 (857) 422-6348";

export function parseSmsOptIn(value: unknown): boolean {
  if (value === true || value === 1) return true;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    return normalized === "true" || normalized === "on" || normalized === "yes" || normalized === "1";
  }
  return false;
}

export function smsOptInNote(optedIn: boolean): string {
  return optedIn ? "SMS opt-in: yes" : "SMS opt-in: no";
}

export function appendSmsOptInToNotes(
  notes: string | null | undefined,
  optedIn: boolean
): string {
  const marker = smsOptInNote(optedIn);
  const existing = (notes ?? "").trim();
  if (!existing) return marker;
  if (existing.includes("SMS opt-in:")) {
    return existing.replace(/SMS opt-in:\s*(yes|no)/i, marker);
  }
  return `${existing}\n${marker}`;
}
