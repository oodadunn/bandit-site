export type QuoteSubmitForm = {
  customer_name: string;
  company: string;
  email: string;
  delivery_address: string;
  delivery_city: string;
  delivery_state: string;
  delivery_zip: string;
};

export type QuoteSubmitIssue = {
  id: string;
  message: string;
  targetId: string;
};

export type AddressAutofillParts = {
  street: string;
  full_address: string;
  city: string;
  state: string;
  zip: string;
};

export type UsAddressValue = {
  street: string;
  city: string;
  state: string;
  zip: string;
};

export function applyAddressAutofillSelection(
  current: UsAddressValue,
  parts: AddressAutofillParts
): UsAddressValue {
  return {
    street: (parts.street || parts.full_address || current.street).trim(),
    city: (parts.city || current.city).trim(),
    state: (parts.state || current.state).trim(),
    zip: (parts.zip || current.zip).replace(/-.*$/, "").trim(),
  };
}

export function quoteSubmitIssues(input: {
  itemCount: number;
  form: QuoteSubmitForm;
  requireFullAddress?: boolean;
}): QuoteSubmitIssue[] {
  const issues: QuoteSubmitIssue[] = [];
  const name = input.form.customer_name.trim();
  const company = input.form.company.trim();
  const email = input.form.email.trim();
  const zip = input.form.delivery_zip.trim();
  const street = input.form.delivery_address.trim();
  const city = input.form.delivery_city.trim();
  const state = input.form.delivery_state.trim();

  if (input.itemCount < 1) {
    issues.push({
      id: "cart",
      message: "Add at least one wire SKU to your cart to request a quote",
      targetId: "quote-cart",
    });
  }
  if (!name) {
    issues.push({ id: "name", message: "Enter a contact name", targetId: "quote-customer-name" });
  }
  if (!company) {
    issues.push({ id: "company", message: "Enter a company name", targetId: "quote-company" });
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    issues.push({ id: "email", message: "Enter a valid email", targetId: "quote-email" });
  }
  if (input.requireFullAddress && !street) {
    issues.push({ id: "street", message: "Enter a street address", targetId: "quote-street" });
  }
  if (input.requireFullAddress && !city) {
    issues.push({ id: "city", message: "Enter a city", targetId: "quote-city" });
  }
  if (input.requireFullAddress && !state) {
    issues.push({ id: "state", message: "Enter a state", targetId: "quote-state" });
  }
  if (!zip) {
    issues.push({ id: "zip", message: "Enter a shipping ZIP", targetId: "quote-zip" });
  }
  return issues;
}

export function quoteSubmitHelperText(issues: QuoteSubmitIssue[]): string {
  if (!issues.length) return "";
  if (issues.length === 1) return issues[0].message;
  return `Still needed: ${issues.map((issue) => issue.message).join("; ")}`;
}

export function canSubmitQuote(input: {
  itemCount: number;
  form: QuoteSubmitForm;
  requireFullAddress?: boolean;
}): boolean {
  return quoteSubmitIssues(input).length === 0;
}
