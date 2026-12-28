export default function TrustMarquee({ items }: { items: string[] }) {
  const loop = [...items, ...items];
  return (
    <div className="trust-marquee" aria-label={items.join(", ")}>
      <div className="trust-marquee-track py-5">
        {loop.map((item, index) => (
          <div
            key={`${item}-${index}`}
            className="flex items-center gap-2.5 whitespace-nowrap text-xs sm:text-sm uppercase tracking-[0.16em] text-[var(--text-primary)] font-semibold"
            aria-hidden={index >= items.length}
          >
            <span className="inline-block h-[2px] w-5 bg-[var(--green-accent)]" aria-hidden />
            {item}
          </div>
        ))}
      </div>
    </div>
  );
}
