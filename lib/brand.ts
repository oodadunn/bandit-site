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
  phoneDisplay: "857-422-6348",
  phoneTel: "+18574226348",
  tagline: "Single-loop bale ties, stump wire, and recurring delivery.",
  city: "Hattiesburg",
  region: "MS",
  regionName: "Mississippi",
  country: "US",
  streetAddress: "607 Woodland Hills Drive",
  postalCode: "39402",
} as const;

export const CONTACT = {
  phoneDisplay: BRAND.phoneDisplay,
  phoneTel: BRAND.phoneTel,
  email: BRAND.email,
} as const;
