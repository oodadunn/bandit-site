"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { CheckCircle2, CreditCard, FileCheck, Mail, Phone, Truck } from "lucide-react";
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
    icon: <Truck size={24} strokeWidth={1.75} aria-hidden="true" />,
  },
  {
    step: "2",
    title: "We email your freight-included delivered quote",
    body: "You receive the delivered total and a Sales Order for quick online e-signature.",
    icon: <FileCheck size={24} strokeWidth={1.75} aria-hidden="true" />,
  },
  {
    step: "3",
    title: "Pay by ACH or card once approved",
    body: "After you approve and pay, we release the shipment and send carrier tracking.",
    icon: <CreditCard size={24} strokeWidth={1.75} aria-hidden="true" />,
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
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--green-bg)] text-[var(--green-accent)]">
                    {item.icon}
                  </span>
                  <span className="inline-flex rounded-full bg-[var(--green-accent)] px-2.5 py-1 text-xs font-black uppercase tracking-wide text-[var(--green-dark)]">
                    Step {item.step}
                  </span>
                </div>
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
