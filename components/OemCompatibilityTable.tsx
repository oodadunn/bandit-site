import Link from "next/link";
import {
  MAX_PAK_BALE_SIZE_NOTE,
  OEM_48X30,
  OEM_60X30,
  OEM_72X30,
  OEM_HORIZONTAL,
  formatOemMachineLine,
  oemOrderHref,
  type OemHorizontalRow,
  type OemVerticalRow,
} from "@/lib/oem-compatibility";

function TableShell({
  caption,
  children,
}: {
  caption: string;
  children: React.ReactNode;
}) {
  return (
    <div className="overflow-x-auto min-w-0 rounded-xl border border-[var(--border-default)]">
      <table className="w-full min-w-[640px] text-sm">
        <caption className="sr-only">{caption}</caption>
        {children}
      </table>
    </div>
  );
}

function SkuLinks({ skus }: { skus?: string[] }) {
  if (!skus?.length) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-x-2 gap-y-1 text-xs">
      {skus.map((sku) => (
        <Link key={sku} href={oemOrderHref(sku)} className="text-[var(--green-accent)] underline">
          {sku}
        </Link>
      ))}
    </div>
  );
}

export function OemVerticalTable({
  title,
  rows,
  note,
}: {
  title: string;
  rows: OemVerticalRow[];
  note?: string;
}) {
  const hasMaxPak = rows.some((row) => row.manufacturer === "Max-Pak");
  return (
    <section className="space-y-3 min-w-0">
      <h2 className="font-display text-2xl text-[var(--text-primary)]">{title}</h2>
      <p className="text-sm text-[var(--text-secondary)]">Vertical bales are tied in one direction only, never bidirectional.</p>
      {(note || hasMaxPak) && (
        <p className="text-sm text-[var(--text-secondary)]">{note ?? MAX_PAK_BALE_SIZE_NOTE}</p>
      )}
      <TableShell caption={title}>
        <thead>
          <tr className="bg-[var(--bg-secondary)] text-left text-[var(--text-secondary)]">
            <th scope="col" className="px-4 py-3 font-semibold">Manufacturer</th>
            <th scope="col" className="px-4 py-3 font-semibold">Model(s)</th>
            <th scope="col" className="px-4 py-3 font-semibold">Nominal bale size</th>
            <th scope="col" className="px-4 py-3 font-semibold">Typical OCC weight</th>
            <th scope="col" className="px-4 py-3 font-semibold">Ties per bale</th>
            <th scope="col" className="px-4 py-3 font-semibold">Recommended Bandit Wire</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const machine = formatOemMachineLine(row);
            return (
              <tr key={`${row.manufacturer}-${row.models}`} className="border-t border-[var(--border-default)]">
                <th scope="row" className="px-4 py-3 font-semibold text-[var(--text-primary)]">{row.manufacturer}</th>
                <td className="px-4 py-3 text-[var(--text-secondary)]">
                  <div>{row.models}</div>
                  {machine && <div className="text-xs mt-1">{machine}</div>}
                </td>
                <td className="px-4 py-3 text-[var(--text-secondary)]">{row.baleSize}</td>
                <td className="px-4 py-3 text-[var(--text-secondary)]">{row.baleWeight}</td>
                <td className="px-4 py-3 text-[var(--text-secondary)]">{row.tieSlots}</td>
                <td className="px-4 py-3 text-[var(--text-primary)]">
                  {row.recommendedWire}
                  <SkuLinks skus={row.orderSkus} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </TableShell>
    </section>
  );
}

export function OemHorizontalTable({
  title = "Horizontal auto-tie and two-ram balers",
  rows = OEM_HORIZONTAL,
}: {
  title?: string;
  rows?: OemHorizontalRow[];
}) {
  return (
    <section className="space-y-3 min-w-0">
      <h2 className="font-display text-2xl text-[var(--text-primary)]">{title}</h2>
      <TableShell caption={title}>
        <thead>
          <tr className="bg-[var(--bg-secondary)] text-left text-[var(--text-secondary)]">
            <th scope="col" className="px-4 py-3 font-semibold">Manufacturer</th>
            <th scope="col" className="px-4 py-3 font-semibold">Model(s)</th>
            <th scope="col" className="px-4 py-3 font-semibold">Baler type</th>
            <th scope="col" className="px-4 py-3 font-semibold">Cross-section</th>
            <th scope="col" className="px-4 py-3 font-semibold">Wire feed</th>
            <th scope="col" className="px-4 py-3 font-semibold">Recommended Bandit Wire</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={`${row.manufacturer}-${row.models}`} className="border-t border-[var(--border-default)]">
              <th scope="row" className="px-4 py-3 font-semibold text-[var(--text-primary)]">{row.manufacturer}</th>
              <td className="px-4 py-3 text-[var(--text-secondary)]">{row.models}</td>
              <td className="px-4 py-3 text-[var(--text-secondary)]">{row.balerType}</td>
              <td className="px-4 py-3 text-[var(--text-secondary)]">{row.crossSection}</td>
              <td className="px-4 py-3 text-[var(--text-secondary)]">{row.feedSystem}</td>
              <td className="px-4 py-3 text-[var(--text-primary)]">{row.recommendedWire}</td>
            </tr>
          ))}
        </tbody>
      </TableShell>
    </section>
  );
}

export function OemTablesForBaler({ size }: { size?: "48x30" | "60x30" | "72x30" | "stump" | "all" }) {
  if (size === "48x30") {
    return <OemVerticalTable title="Max-Pak 48 in vertical balers" rows={OEM_48X30} />;
  }
  if (size === "60x30") {
    return <OemVerticalTable title="60×30 mill-size vertical balers" rows={OEM_60X30} />;
  }
  if (size === "72x30") {
    return <OemVerticalTable title="72×30 wide-mouth vertical balers" rows={OEM_72X30} />;
  }
  if (size === "stump") {
    return <OemHorizontalTable />;
  }
  return (
    <div className="space-y-10">
      <OemVerticalTable title="Max-Pak 48 in vertical balers" rows={OEM_48X30} />
      <OemVerticalTable title="60×30 mill-size vertical balers" rows={OEM_60X30} />
      <OemVerticalTable title="72×30 wide-mouth vertical balers" rows={OEM_72X30} />
      <OemHorizontalTable />
    </div>
  );
}
