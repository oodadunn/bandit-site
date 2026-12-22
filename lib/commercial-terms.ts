/**
 * Customer-facing Bandit Wire LLC commercial terms.
 * Keep this copy free of vendor identity, wholesale cost, and margin.
 */
import { BRAND } from "@/lib/brand";

export const COMMERCIAL_TERMS_PATH = "/terms";
export const COMMERCIAL_TERMS_URL = `${BRAND.siteUrl}${COMMERCIAL_TERMS_PATH}`;
export const COMMERCIAL_TERMS_EFFECTIVE_DATE = "December 22, 2026";

export const SALES_ORDER_ACCEPTANCE_LABEL =
  "I represent that I am authorized to bind the Buyer named above, agree to the Commercial Terms & Conditions (including the full Terms & Conditions at banditwire.com/terms), authorize payment per the stated terms, and consent to execute this Sales Order electronically under the ESIGN Act and UETA.";

export const SALES_ORDER_TERMS_SUMMARY: string[] = [
  "Payment is due upon Sales Order acceptance via Stripe Invoice (ACH Direct Debit or Credit/Debit Card) unless Seller has separately approved written net terms. For enrolled recurring auto-delivery schedules, Seller will email at least 7 days before each shipment so Buyer may pause, reschedule, or cancel prior to shipment.",
  "Delivery windows are good-faith estimates. Buyer is responsible for unloading unless liftgate service is expressly included on this Sales Order. Carrier accessorial charges caused by inaccurate receiving details or site conditions, including unrequested liftgate, residential or limited-access delivery, inside delivery, redelivery, driver detention, or reweigh/reclass, are Buyer's responsibility.",
  "Buyer must inspect all pallets, bundles, boxes, and spools upon delivery, note any visible damage, broken bands, or shortage on the carrier's Bill of Lading / delivery receipt before signing, and notify Bandit Wire LLC in writing at orders@banditwire.com with photos and the signed BOL within 48 hours of delivery. A clean BOL signature waives visible-damage and shortage claims.",
  "Steel baling wire is sold subject to standard industry manufacturing tolerances for gauge, length, bundle count, weight, and finish. Buyer is responsible for confirming wire gauge, length, and type compatibility with Buyer's specific baler model before ordering.",
  "Orders may not be canceled after shipment release without Seller's written approval. Approved returns of unopened, undamaged full bundles, pallets, or boxes in original condition are subject to return freight at Buyer's expense plus a 20% restocking fee. Opened bundles and special-order items are non-returnable.",
  "Buyer is responsible for all applicable sales, use, or excise taxes. Tax-exempt purchases require a valid resale or tax-exemption certificate prior to or at payment. If a valid certificate is not provided or is later disallowed, Buyer remains liable for any resulting tax, penalty, or interest.",
  "Seller warrants that wire conforms to the product description on this Sales Order at delivery. All other warranties, express or implied, including merchantability and fitness for a particular purpose, are disclaimed. Seller's total liability for any claim arising out of an order is limited to the purchase price paid for the affected order. Seller is not liable for indirect, incidental, special, consequential, or equipment-downtime damages.",
  "These terms are governed by the laws of the State of Mississippi, without regard to conflict-of-law principles, with venue in the state or federal courts located in Mississippi.",
];

export const SALES_ORDER_TERMS_INCORPORATION = `This Sales Order incorporates the full Bandit Wire LLC Commercial Terms & Conditions of Sale at ${COMMERCIAL_TERMS_URL}.`;
