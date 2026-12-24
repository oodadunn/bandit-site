export const BRAND = {
  name: "Bandit Wire",
  legalName: "Bandit Wire LLC",
  shortName: "BANDIT",
  wordmark: "WIRE",
  domain: "banditwire.com",
  canonicalHost: "www.banditwire.com",
  siteUrl: "https://www.banditwire.com",
  legacyDomain: "banditrecycling.com",
  email: "orders@banditwire.com",
  serviceEmail: "orders@banditwire.com",
  supportEmail: "support@banditwire.com",
  salesEmail: "sales@banditwire.com",
  ordersEmail: "orders@banditwire.com",
  phoneDisplay: "857-422-6348",
  phoneDisplayIntl: "+1 (857) 422-6348",
  phoneTel: "+18574226348",
  tagline: "Single-loop bale ties, stump wire, and recurring delivery.",
  country: "US",
  serviceArea: "United States",
  fulfillment: "Ships Nationwide from Regional Warehouses",
} as const;

export const CONTACT = {
  phoneDisplay: BRAND.phoneDisplay,
  phoneTel: BRAND.phoneTel,
  email: BRAND.email,
} as const;
