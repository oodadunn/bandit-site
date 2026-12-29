import Link from "next/link";
import CoverImage from "@/components/CoverImage";
import HorizontalRetailPrice from "@/components/HorizontalRetailPrice";
import { BOX_WIRE, STUMP_SPOOLS } from "@/lib/wire-catalog";
import { HORIZONTAL_RETAIL_EFFECTIVE_LABEL } from "@/lib/horizontal-retail";
import { BANDIT_PHOTOS } from "@/lib/images";

export function BoxWireCatalogCards() {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-2xl text-[var(--text-primary)]">Black annealed auto-tie box wire</h2>
        <p className="text-sm text-[var(--text-secondary)] mt-2">
          10, 11, and 12 ga cartons share the same published price. Order by carton or full skid. Prices effective {HORIZONTAL_RETAIL_EFFECTIVE_LABEL}, before freight.
        </p>
      </div>
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
        {BOX_WIRE.map((box) => (
          <div key={box.id} className="card-dark min-w-0">
            <div className="text-xs uppercase tracking-[0.14em] text-[var(--green-accent)] mb-2">{box.id}</div>
            <h3 className="text-lg font-bold text-[var(--text-primary)] mb-2">{box.name}</h3>
            <p className="text-sm text-[var(--text-secondary)] mb-3">
              {box.finish} · {box.gauge} ga · {box.weightLb} lb carton · {box.cartonsPerSkid} cartons / skid
            </p>
            <HorizontalRetailPrice sku={box.id} />
            <div className="mt-4 flex flex-wrap gap-2">
              <Link href={`/wire/products/${box.id}`} className="btn-ghost-green text-sm">
                View carton
              </Link>
              <Link href={`/quote?service=box&sku=${box.id}&qty=1`} className="btn-ghost-green text-sm">
                Quote 1 carton
              </Link>
              <Link href={`/quote?service=box&sku=${box.id}&qty=${box.cartonsPerSkid}`} className="btn-ghost-green text-sm">
                Quote full skid
              </Link>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function StemWireCatalogCards() {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-2xl text-[var(--text-primary)]">Stand / stump / tall stem spools</h2>
        <p className="text-sm text-[var(--text-secondary)] mt-2">
          Order by spool count: 1–11, 12, or a 24-spool truckload. Black annealed 10 ga and 11 ga prices are published.
          Galvanized high-tensile 11 ga and 12 ga stay quote on request.
        </p>
      </div>
      <div className="grid md:grid-cols-2 gap-4">
        {STUMP_SPOOLS.map((spool) => (
          <div key={spool.id} className="card-dark min-w-0">
            <CoverImage
              src={BANDIT_PHOTOS.standStumpSpool.src}
              alt={BANDIT_PHOTOS.standStumpSpool.alt}
              aspect={BANDIT_PHOTOS.standStumpSpool.aspect}
              sizes="(min-width: 768px) 40vw, 90vw"
              className="rounded-xl mb-4"
            />
            <div className="text-xs uppercase tracking-[0.14em] text-[var(--green-accent)] mb-2">{spool.id}</div>
            <h3 className="text-lg font-bold text-[var(--text-primary)] mb-2">{spool.name}</h3>
            <p className="text-sm text-[var(--text-secondary)] mb-3">
              {spool.finish} · {spool.gauge} gauge · about {spool.weightLb.toLocaleString()} lb spool
            </p>
            <HorizontalRetailPrice sku={spool.id} />
            <div className="mt-4 flex flex-wrap gap-2">
              <Link href={`/wire/products/${spool.id}`} className="btn-ghost-green text-sm">
                View spool
              </Link>
              <Link href={`/quote?service=stump&sku=${spool.id}&qty=1`} className="btn-ghost-green text-sm">
                Quote 1 spool
              </Link>
              {spool.finish === "Black Annealed" && (
                <>
                  <Link href={`/quote?service=stump&sku=${spool.id}&qty=12`} className="btn-ghost-green text-sm">
                    Quote 12
                  </Link>
                  <Link href={`/quote?service=stump&sku=${spool.id}&qty=24`} className="btn-ghost-green text-sm">
                    Quote 24
                  </Link>
                </>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
