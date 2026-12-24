import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { COMMERCIAL_TERMS_EFFECTIVE_DATE } from "@/lib/commercial-terms";

export const metadata: Metadata = {
  title: "Commercial Terms & Conditions | Bandit Wire LLC",
  description:
    "Bandit Wire LLC Commercial Terms & Conditions of Sale for B2B quotes, Sales Orders, and purchases of baling wire and related supplies.",
  robots: { index: true, follow: true },
  alternates: { canonical: "/terms" },
};

const COMPANY = BRAND.legalName;
const WEBSITE = BRAND.siteUrl;
const EMAIL = BRAND.email;
const SUPPORT_EMAIL = BRAND.supportEmail;
const PHONE = BRAND.phoneDisplayIntl;

export default function TermsPage() {
  return (
    <div className="bg-[#0A0A0A] min-h-screen">
      <div className="bg-[#050505] border-b border-[#1F2937] py-12">
        <div className="container-site">
          <div className="badge-green mb-4">Legal</div>
          <h1 className="text-4xl font-black text-white mb-2">Commercial Terms &amp; Conditions of Sale</h1>
          <p className="text-gray-400 text-sm">
            {COMPANY} · Effective Date: {COMMERCIAL_TERMS_EFFECTIVE_DATE}
          </p>
        </div>
      </div>

      <div className="container-site py-16">
        <div className="max-w-3xl">
          <div className="mb-8 p-4 bg-[#39FF14]/5 border border-[#39FF14]/20 rounded-xl">
            <p className="text-sm text-[#39FF14] font-semibold mb-1">Summary</p>
            <p className="text-sm text-gray-300 leading-relaxed">
              These Commercial Terms &amp; Conditions of Sale govern B2B quotes, Sales Orders, and purchases of
              baling wire and related supplies from {COMPANY}. Payment is due upon Sales Order acceptance unless
              written net terms are separately approved. Inspect freight at delivery, note exceptions on the BOL,
              and report claims within 48 hours.
            </p>
          </div>

          <div className="prose-legal">
            <Section title="1. Scope & Acceptance">
              <p>
                These Commercial Terms &amp; Conditions of Sale (&ldquo;Terms&rdquo;) apply to all business-to-business
                quotes, Sales Orders, and purchases of baling wire and related supplies from {COMPANY}{" "}
                (&ldquo;Seller,&rdquo; &ldquo;Bandit Wire,&rdquo; &ldquo;we,&rdquo; &ldquo;us,&rdquo; or &ldquo;our&rdquo;) by the purchasing
                business (&ldquo;Buyer&rdquo;).
              </p>
              <p>
                By requesting a quote, accepting a Sales Order, submitting payment, or otherwise purchasing goods
                from Seller, Buyer agrees to these Terms. Any additional or conflicting terms in a Buyer purchase
                order or other document are rejected unless Seller agrees to them in a writing signed by Seller.
              </p>
              <p>
                These Terms also apply to Buyer&apos;s use of the website located at <strong>{WEBSITE}</strong> (the
                &ldquo;Site&rdquo;) in connection with quotes and orders.
              </p>
            </Section>

            <Section title="2. Quotes & Pricing">
              <p>
                Delivered quotes include estimated LTL freight based on the delivery address and receiving
                conditions provided by Buyer. Quotes are valid for 7 calendar days unless otherwise stated on the
                quote or Sales Order.
              </p>
              <p>
                Material changes to the delivery address, dock access, receiving conditions, or quantity may
                adjust freight or the order total. Seller will confirm any revised delivered total before
                requiring payment whenever practicable.
              </p>
            </Section>

            <Section title="3. Payment Terms & Authorization">
              <p>
                Payment is due upon Sales Order acceptance via Stripe Invoice (ACH Direct Debit or Credit/Debit
                Card) unless written net terms are separately approved by Seller.
              </p>
              <p>
                By accepting a Sales Order, Buyer authorizes Seller to collect the stated amount. For enrolled
                recurring auto-delivery schedules, Buyer authorizes Seller to collect payment for recurring
                shipments on the selected cadence. Seller will send at least 7 days&apos; advance email notice before
                each recurring shipment, allowing Buyer to pause, reschedule, or cancel prior to shipment.
              </p>
            </Section>

            <Section title="4. Title, Risk of Loss & Freight Accessorials">
              <p>
                Delivery windows are good-faith estimates, not guaranteed delivery dates. Title and risk of loss
                pass to Buyer upon tender of the goods to Buyer or Buyer&apos;s carrier at the delivery location,
                except to the extent a timely freight claim is preserved under Section 5.
              </p>
              <p>
                Buyer is responsible for unloading at delivery unless liftgate service is expressly included on
                the Sales Order. Any carrier accessorial charges caused by inaccurate receiving details or site
                conditions are Buyer&apos;s responsibility, including unrequested liftgate, residential or
                limited-access delivery, inside delivery, redelivery, driver detention, or reweigh/reclass.
              </p>
            </Section>

            <Section title="5. Inspection, Freight Damage & Shortage Claims (48-Hour Rule)">
              <p>
                Buyer must inspect all pallets, bundles, boxes, and spools upon delivery. Buyer must note any
                visible damage, broken bands, or shortage explicitly on the carrier&apos;s Bill of Lading (BOL) /
                delivery receipt before signing.
              </p>
              <p>
                Buyer must notify {COMPANY} in writing at <strong>orders@banditwire.com</strong> with photos and the signed BOL
                within <strong>48 hours</strong> of delivery. A clean BOL signature waives visible-damage and
                shortage claims.
              </p>
            </Section>

            <Section title="6. Product Specifications & Baler Compatibility">
              <p>
                Steel baling wire is sold subject to standard industry manufacturing tolerances for gauge,
                length, bundle count, weight, and finish.
              </p>
              <p>
                Buyer is responsible for confirming wire gauge, length, and type compatibility with Buyer&apos;s
                specific baler model prior to ordering. Compatibility information published on the Site is
                general guidance and does not replace Buyer&apos;s confirmation against the baler manual or current
                bundle label.
              </p>
            </Section>

            <Section title="7. Cancellations, Returns & Restocking">
              <p>
                Orders may not be canceled after shipment release without Seller&apos;s written approval. Approved
                returns of unopened, undamaged full bundles, pallets, or boxes in original condition are subject
                to return freight at Buyer&apos;s expense plus a 20% restocking fee.
              </p>
              <p>Opened bundles or special-order items are non-returnable.</p>
            </Section>

            <Section title="8. Sales Tax & Tax-Exempt Certificates">
              <p>
                Buyer is responsible for all applicable sales, use, or excise taxes. For tax-exempt purchases,
                Buyer must furnish a valid resale or tax-exemption certificate prior to or at payment.
              </p>
              <p>
                If a valid certificate is not provided or is later disallowed, Buyer remains liable for any
                resulting tax, penalty, or interest.
              </p>
            </Section>

            <Section title="9. Limited Warranty & Limitation of Liability">
              <p>
                Seller warrants that wire conforms to the product description on the Sales Order at delivery.
              </p>
              <p>
                ALL OTHER WARRANTIES, EXPRESS OR IMPLIED (INCLUDING MERCHANTABILITY AND FITNESS FOR A PARTICULAR
                PURPOSE), ARE DISCLAIMED. SELLER&apos;S TOTAL LIABILITY FOR ANY CLAIM ARISING OUT OF AN ORDER IS
                STRICTLY LIMITED TO THE PURCHASE PRICE PAID FOR THE AFFECTED ORDER. IN NO EVENT SHALL SELLER BE
                LIABLE FOR INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL, OR EQUIPMENT-DOWNTIME DAMAGES.
              </p>
            </Section>

            <Section title="10. Force Majeure">
              <p>
                Seller is not liable for delays caused by carrier disruptions, mill or supply shortages, severe
                weather, strikes, or other events beyond Seller&apos;s reasonable control.
              </p>
            </Section>

            <Section title="11. Electronic Signatures (ESIGN / UETA)">
              <p>
                Electronic execution of a Sales Order constitutes a legally binding signature under the federal
                ESIGN Act and applicable Uniform Electronic Transactions Act (UETA). Seller retains the signer
                name, title, timestamp, and IP address as the audit record of that electronic signature.
              </p>
            </Section>

            <Section title="12. Governing Law & Venue">
              <p>
                These Terms are governed by the laws of the State of Mississippi, without regard to
                conflict-of-law principles. Venue for any dispute arising out of these Terms or an order lies in
                the state or federal courts located in Mississippi. Buyer consents to the personal jurisdiction
                of those courts.
              </p>
            </Section>

            <Section title="13. SMS / Mobile Messaging Program">
              <p>
                <strong>Bandit Wire LLC</strong> operates an SMS / mobile messaging program for quote follow-ups,
                order confirmations, shipping and delivery updates, vendor and logistics coordination, and
                customer support. Message frequency varies. <strong>Msg &amp; data rates may apply.</strong>
              </p>
              <p>
                You opt in by checking the optional SMS consent box on a Bandit Wire form that collects a phone
                number. Consent is not a condition of purchase, quote, vendor onboarding, or any other service.
                Providing a phone number alone does not enroll you in SMS.
              </p>
              <p>
                Reply <strong>STOP</strong> to opt out, or <strong>HELP</strong> for help. You may also email{" "}
                <strong>{SUPPORT_EMAIL}</strong> or call <strong>{PHONE}</strong>. After you reply STOP, you will
                receive a single confirmation message and will not receive further SMS messages unless you opt in
                again.
              </p>
              <p>
                Carriers are not liable for any delayed or undelivered messages. See our{" "}
                <Link href="/privacy" className="text-[#39FF14] hover:underline">
                  Privacy Policy
                </Link>{" "}
                for how mobile information and SMS opt-in consent data are handled.
              </p>
            </Section>

            <Section title="14. Changes to These Terms">
              <p>
                Seller may update these Terms by posting a revised version on the Site. The Terms in effect on
                the date Buyer accepts a Sales Order govern that order, unless applicable law requires otherwise.
              </p>
            </Section>

            <Section title="15. Contact">
              <p>Questions about these Commercial Terms &amp; Conditions of Sale may be directed to:</p>
              <div className="mt-4 p-4 bg-[#111111] border border-[#1F2937] rounded-xl">
                <p className="text-white font-semibold">{COMPANY}</p>
                <p>
                  Phone:{" "}
                  <a href={`tel:${BRAND.phoneTel}`} className="text-[#39FF14] hover:underline">
                    {PHONE}
                  </a>
                </p>
                <p>
                  Email:{" "}
                  <a href={`mailto:${SUPPORT_EMAIL}`} className="text-[#39FF14] hover:underline">
                    {SUPPORT_EMAIL}
                  </a>
                </p>
                <p>
                  Orders:{" "}
                  <a href={`mailto:${EMAIL}`} className="text-[#39FF14] hover:underline">
                    {EMAIL}
                  </a>
                </p>
                <p>
                  Sales:{" "}
                  <a href={`mailto:${BRAND.salesEmail}`} className="text-[#39FF14] hover:underline">
                    {BRAND.salesEmail}
                  </a>
                </p>
                <p>
                  Website:{" "}
                  <a href={WEBSITE} className="text-[#39FF14] hover:underline">
                    {WEBSITE}
                  </a>
                </p>
              </div>
            </Section>
          </div>

          <div className="mt-12 pt-8 border-t border-[#1F2937] flex items-center gap-4">
            <Link href="/privacy" className="text-sm text-[#39FF14] hover:underline">
              Privacy Policy
            </Link>
            <span className="text-gray-600">·</span>
            <Link href="/" className="text-sm text-gray-400 hover:text-white transition-colors">
              Back to Home
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mb-10">
      <h2 className="text-xl font-bold text-white mb-4 pb-2 border-b border-[#1F2937]">{title}</h2>
      <div className="space-y-3 text-gray-400 text-sm leading-relaxed">{children}</div>
    </div>
  );
}
