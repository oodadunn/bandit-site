"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { CheckCircle2, Mail, Phone } from "lucide-react";
import CoverImage from "@/components/CoverImage";
import CreateAccountCard from "@/components/CreateAccountCard";
import { BRAND } from "@/lib/brand";
import { BANDIT_PHOTOS } from "@/lib/images";
import { formatUsdFromCents } from "@/lib/pricing";
import {
  formatDeliveryAddress,
  quoteReferenceFromOrderId,
  readQuoteConfirmation,
  receivingLabel,
  type QuoteConfirmation,
} from "@/lib/quote-confirmation";

function FreightDockIcon() {
  return (
    <svg viewBox="0 0 160 112" className="h-24 w-full" aria-hidden="true">
      <rect x="8" y="78" width="144" height="10" rx="2" fill="#E8F8E4" />
      <rect x="18" y="58" width="46" height="22" rx="2" fill="#1B7A32" />
      <rect x="24" y="64" width="10" height="10" rx="1" fill="#39FF14" />
      <rect x="38" y="64" width="10" height="10" rx="1" fill="#B7F5A8" />
      <rect x="70" y="42" width="62" height="38" rx="4" fill="#146B2C" />
      <path d="M70 54h62" stroke="#39FF14" strokeWidth="3" />
      <rect x="78" y="48" width="18" height="12" rx="1.5" fill="#E8F8E4" />
      <circle cx="86" cy="86" r="8" fill="#0F3D1C" />
      <circle cx="86" cy="86" r="3.5" fill="#39FF14" />
      <circle cx="122" cy="86" r="8" fill="#0F3D1C" />
      <circle cx="122" cy="86" r="3.5" fill="#39FF14" />
      <path d="M132 50h16l8 14v16h-24V50z" fill="#1B7A32" />
      <rect x="138" y="56" width="12" height="8" rx="1" fill="#E8F8E4" />
      <path d="M20 50h36v8H20z" fill="#39FF14" />
    </svg>
  );
}

function QuoteSignatureIcon() {
  return (
    <svg viewBox="0 0 160 112" className="h-24 w-full" aria-hidden="true">
      <rect x="38" y="14" width="84" height="84" rx="8" fill="#E8F8E4" />
      <rect x="38" y="14" width="84" height="18" rx="8" fill="#1B7A32" />
      <rect x="50" y="42" width="60" height="5" rx="2" fill="#146B2C" />
      <rect x="50" y="54" width="48" height="5" rx="2" fill="#7BCF6A" />
      <rect x="50" y="66" width="54" height="5" rx="2" fill="#7BCF6A" />
      <path d="M52 86c10-10 16 6 26-2 8-6 12 4 22-2" fill="none" stroke="#1B7A32" strokeWidth="3" strokeLinecap="round" />
      <circle cx="118" cy="84" r="14" fill="#39FF14" />
      <path d="M112 84l4 4 8-9" fill="none" stroke="#0F3D1C" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function PaymentTrackingIcon() {
  return (
    <svg viewBox="0 0 160 112" className="h-24 w-full" aria-hidden="true">
      <rect x="18" y="28" width="78" height="50" rx="8" fill="#1B7A32" />
      <rect x="18" y="40" width="78" height="10" fill="#0F3D1C" />
      <rect x="28" y="58" width="28" height="8" rx="2" fill="#39FF14" />
      <rect x="62" y="58" width="22" height="8" rx="2" fill="#B7F5A8" />
      <circle cx="112" cy="40" r="16" fill="#E8F8E4" />
      <path d="M112 32v10l7 4" fill="none" stroke="#1B7A32" strokeWidth="3" strokeLinecap="round" />
      <path d="M104 78c10-16 28-16 38 0" fill="none" stroke="#39FF14" strokeWidth="3" />
      <circle cx="104" cy="78" r="5" fill="#1B7A32" />
      <circle cx="142" cy="78" r="5" fill="#1B7A32" />
      <path d="M118 70h16" stroke="#146B2C" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

const NEXT_STEPS: Array<{
  step: string;
  title: string;
  body: string;
  icon: ReactNode;
}> = [
  {
    step: "1",
    title: "We lock in exact LTL freight to your site",
    body: "We confirm carrier pricing for delivery to your loading dock, or liftgate delivery if you do not have a dock or forklift.",
    icon: <FreightDockIcon />,
  },
  {
    step: "2",
    title: "We email your freight-included delivered quote",
    body: "You receive the delivered total and a Sales Order for quick online e-signature.",
    icon: <QuoteSignatureIcon />,
  },
  {
    step: "3",
    title: "Pay by ACH or card once approved",
    body: "After you approve and pay, we release the shipment and send carrier tracking.",
    icon: <PaymentTrackingIcon />,
  },
];

export default function QuoteThankYou({ fallbackReference }: { fallbackReference?: string }) {
  const [confirmation, setConfirmation] = useState<QuoteConfirmation | null>(null);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
    setConfirmation(readQuoteConfirmation());
  }, []);

  const reference =
    confirmation?.reference ||
    (fallbackReference?.toUpperCase().startsWith("BW-")
      ? fallbackReference.toUpperCase()
      : fallbackReference
        ? quoteReferenceFromOrderId(fallbackReference)
        : "");
  const email = confirmation?.email;
  const address = confirmation ? formatDeliveryAddress(confirmation) : "";

  return (
    <div className="bg-[var(--bg-primary)] py-16">
      <div className="container-site max-w-6xl">
        <div className="grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] gap-8 items-start mb-8">
          <div>
            <p className="badge-green mb-4">Quote request received</p>
            <h1 className="font-display text-3xl sm:text-5xl text-[var(--text-primary)] mb-4">
              Thanks for Your Quote Request
            </h1>
            <p className="text-[var(--text-secondary)] text-lg leading-relaxed">
              {reference ? (
                <>
                  Reference <span className="font-mono font-semibold text-[var(--text-primary)]">{reference}</span>
                  {". "}
                </>
              ) : null}
              {email
                ? `A confirmation email is on its way to ${email}.`
                : "A confirmation email is on its way."}{" "}
              We will confirm LTL freight and the delivered total before you pay.
            </p>
          </div>
          <CoverImage
            src={BANDIT_PHOTOS.singleLoopBundle.src}
            alt={BANDIT_PHOTOS.singleLoopBundle.alt}
            sizes="(min-width: 1024px) 36vw, 90vw"
            className="rounded-xl"
            priority
          />
        </div>

        <section className="card-dark mb-8">
          <h2 className="text-xl font-bold text-[var(--text-primary)] mb-4">Request Summary</h2>
          {confirmation ? (
            <dl className="grid sm:grid-cols-2 gap-4 text-sm">
              <div className="sm:col-span-2">
                <dt className="text-[var(--text-tertiary)] mb-2">Wire requested</dt>
                <dd className="space-y-2">
                  {confirmation.items.map((item) => (
                    <div
                      key={`${item.sku}-${item.quantity}`}
                      className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 rounded-lg border border-[var(--border-default)] px-3 py-2"
                    >
                      <div>
                        <div className="font-mono text-[var(--text-primary)]">{item.sku}</div>
                        <div className="text-[var(--text-secondary)]">
                          {item.name} · {item.quantity} {item.unitLabel}
                        </div>
                      </div>
                      <div className="text-[var(--text-primary)] font-semibold">
                        {item.lineTotalCents != null ? formatUsdFromCents(item.lineTotalCents) : "Quoted with freight"}
                      </div>
                    </div>
                  ))}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--text-tertiary)]">Estimated wire subtotal</dt>
                <dd className="text-[var(--text-primary)] font-semibold mt-1">
                  {confirmation.subtotalCents != null
                    ? `${formatUsdFromCents(confirmation.subtotalCents)} before freight`
                    : "Confirmed on the delivered quote"}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--text-tertiary)]">Receiving</dt>
                <dd className="text-[var(--text-primary)] font-semibold mt-1">
                  {receivingLabel(confirmation.receiving)}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-[var(--text-tertiary)]">Delivery address</dt>
                <dd className="text-[var(--text-primary)] font-semibold mt-1">
                  {address || confirmation.deliveryZip || "ZIP provided with the request"}
                </dd>
              </div>
              {confirmation.taxExempt && (
                <div className="sm:col-span-2">
                  <dt className="text-[var(--text-tertiary)]">Tax exemption</dt>
                  <dd className="text-[var(--text-primary)] mt-1">
                    Tax-exempt request
                    {confirmation.taxExemptionId ? ` · ID ${confirmation.taxExemptionId}` : ""}
                    {confirmation.taxExemptionState ? ` · ${confirmation.taxExemptionState}` : ""}
                  </dd>
                </div>
              )}
              <div>
                <dt className="text-[var(--text-tertiary)]">Fulfillment</dt>
                <dd className="text-[var(--text-primary)] font-semibold mt-1">
                  {confirmation.fulfillment === "recurring"
                    ? `Recurring auto-delivery${confirmation.cadenceLabel ? ` · ${confirmation.cadenceLabel}` : ""}`
                    : "One-time order"}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--text-tertiary)]">Company</dt>
                <dd className="text-[var(--text-primary)] font-semibold mt-1">
                  {confirmation.company || confirmation.customerName}
                </dd>
              </div>
            </dl>
          ) : (
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
              Your request is in our queue. If you just submitted the form, keep this page open or check your inbox
              for the confirmation email. You can also submit another quote or call us with the reference above.
            </p>
          )}
        </section>

        {confirmation?.email ? (
          <CreateAccountCard
            email={confirmation.email}
            name={confirmation.customerName}
            company={confirmation.company}
          />
        ) : null}

        <section className="mb-8">
          <h2 className="text-xl font-bold text-[var(--text-primary)] mb-4">What Happens Next</h2>
          <ol className="grid gap-4 md:grid-cols-3">
            {NEXT_STEPS.map((item) => (
              <li key={item.step} className="card-dark flex flex-col gap-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="inline-flex rounded-full bg-[var(--green-accent)] px-2.5 py-1 text-xs font-black uppercase tracking-wide text-[var(--green-dark)]">
                    Step {item.step}
                  </span>
                </div>
                <div className="rounded-xl bg-[var(--green-bg)] px-2 py-1">{item.icon}</div>
                <div>
                  <h3 className="font-semibold text-[var(--text-primary)]">{item.title}</h3>
                  <p className="text-sm text-[var(--text-secondary)] mt-1 leading-relaxed">{item.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="card-dark mb-8">
          <h2 className="text-xl font-bold text-[var(--text-primary)] mb-3">Need help with this request?</h2>
          <p className="text-sm text-[var(--text-secondary)] mb-4">
            Reply to your confirmation email or contact Bandit Wire orders with your reference number.
          </p>
          <div className="flex flex-col sm:flex-row gap-4">
            <a
              href={`mailto:${BRAND.email}`}
              className="inline-flex items-center gap-2 text-[var(--green-accent)] font-semibold hover:underline"
            >
              <Mail size={16} /> {BRAND.email}
            </a>
            <a
              href={`tel:${BRAND.phoneTel}`}
              className="inline-flex items-center gap-2 text-[var(--green-accent)] font-semibold hover:underline"
            >
              <Phone size={16} /> {BRAND.phoneDisplay}
            </a>
          </div>
        </section>

        <div className="flex flex-col sm:flex-row gap-3">
          <Link href="/quote" className="btn-primary justify-center">
            Submit Another Quote
          </Link>
          <Link href="/wire/order" className="btn-secondary justify-center">
            Browse Single-Loop Wire
          </Link>
          <Link href="/" className="btn-ghost-green justify-center">
            Back to Home
          </Link>
        </div>

        <p className="mt-8 inline-flex items-center gap-2 text-sm text-[var(--text-tertiary)]">
          <CheckCircle2 size={16} className="text-[var(--green-accent)]" />
          No payment is due until you approve the freight-included delivered quote.
        </p>
      </div>
    </div>
  );
}
