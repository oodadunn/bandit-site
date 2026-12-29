import { FV_WIRE_BRAND } from "@/lib/fvwire-host";

export default function FvWireChrome({
  children,
  subtitle,
}: {
  children: React.ReactNode;
  subtitle?: string;
}) {
  return (
    <div className="min-h-screen bg-white text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-4">
          <img
            src={FV_WIRE_BRAND.logoSrc}
            alt="FV Wire"
            width={48}
            height={48}
            className="h-12 w-12 object-contain"
          />
          <div>
            <p className="text-lg font-semibold tracking-tight text-slate-800">FV Wire</p>
            <p className="text-xs text-slate-500">{subtitle || FV_WIRE_BRAND.domain}</p>
          </div>
        </div>
      </header>
      <main>{children}</main>
      <footer className="border-t border-slate-200 px-4 py-6 text-center text-xs text-slate-500">
        {FV_WIRE_BRAND.domain}
      </footer>
    </div>
  );
}
