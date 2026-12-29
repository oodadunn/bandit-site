import Link from "next/link";
import CoverImage from "@/components/CoverImage";
import HorizontalRetailPrice from "@/components/HorizontalRetailPrice";
import { BOX_WIRE, STUMP_SPOOLS, type BoxWire, type StumpSpool } from "@/lib/wire-catalog";
import { HORIZONTAL_RETAIL_EFFECTIVE_LABEL } from "@/lib/horizontal-retail";
import { BANDIT_PHOTOS } from "@/lib/images";
import { BoxWireIcon, StumpWireIcon } from "@/components/bandit-icons";
import WireGaugeIndicator from "@/components/WireGaugeIndicator";

function stumpSpoolPhoto(spool: StumpSpool) {
  return spool.finish === "High Tensile" ? BANDIT_PHOTOS.stumpSpoolHighTensile : BANDIT_PHOTOS.stumpSpoolBlackAnnealed;
}

function ProductPhoto({ src, alt }: { src: string; alt: string }) {
  return (
    <CoverImage
      src={src}
      alt={alt}
      aspect="4/3"
      sizes="(min-width: 1024px) 22vw, (min-width: 640px) 38vw, 90vw"
      className="media-frame rounded-lg"
      imageClassName="object-cover object-center"
      zoom
    />
  );
}

function BoxWireCard({ box }: { box: BoxWire }) {
  return (
    <div className="card-dark group grid min-w-0 gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(10.5rem,42%)] sm:items-center">
      <div className="min-w-0">
        <div className="text-xs uppercase tracking-[0.14em] text-[var(--green-accent)] mb-2">{box.id}</div>
        <h3 className="text-lg font-bold text-[var(--text-primary)] mb-2 flex items-center gap-2">
          <BoxWireIcon size={22} className="shrink-0 text-[var(--text-secondary)]" />
          {box.name}
        </h3>
        <p className="text-sm text-[var(--text-secondary)] mb-3 flex flex-wrap items-center gap-2">
          <WireGaugeIndicator gauge={box.gauge} />
          <span>
            · {box.finish} · {box.weightLb} lb carton · {box.cartonsPerSkid} cartons / skid
          </span>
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
      <ProductPhoto src={BANDIT_PHOTOS.boxWirePallet.src} alt={BANDIT_PHOTOS.boxWirePallet.alt} />
    </div>
  );
}

function StemWireCard({ spool }: { spool: StumpSpool }) {
  const photo = stumpSpoolPhoto(spool);
  return (
    <div className="card-dark group grid min-w-0 gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(10.5rem,42%)] sm:items-center">
      <div className="min-w-0">
        <div className="text-xs uppercase tracking-[0.14em] text-[var(--green-accent)] mb-2">{spool.id}</div>
        <h3 className="text-lg font-bold text-[var(--text-primary)] mb-2 flex items-center gap-2">
          <StumpWireIcon size={22} className="shrink-0 text-[var(--text-secondary)]" />
          {spool.name}
        </h3>
        <p className="text-sm text-[var(--text-secondary)] mb-3 flex flex-wrap items-center gap-2">
          <WireGaugeIndicator gauge={spool.gauge} />
          <span>
            · {spool.finish} · about {spool.weightLb.toLocaleString()} lb spool
          </span>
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
      <ProductPhoto src={photo.src} alt={photo.alt} />
    </div>
  );
}

export function BoxWireCatalogCards() {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-2xl text-[var(--text-primary)]">Black annealed auto-tie box wire</h2>
        <p className="text-sm text-[var(--text-secondary)] mt-2">
          10, 11, and 12 ga cartons share the same published price. Order by carton or full skid. Prices effective {HORIZONTAL_RETAIL_EFFECTIVE_LABEL}, before freight.
        </p>
      </div>
      <div className="grid lg:grid-cols-2 gap-4">
        {BOX_WIRE.map((box) => (
          <BoxWireCard key={box.id} box={box} />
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
      <div className="grid lg:grid-cols-2 gap-4">
        {STUMP_SPOOLS.map((spool) => (
          <StemWireCard key={spool.id} spool={spool} />
        ))}
      </div>
    </div>
  );
}
