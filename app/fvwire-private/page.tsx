import type { Metadata } from "next";
import { FV_WIRE_BRAND } from "@/lib/fvwire-host";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Private Quote Portal",
  description: "Please use the quote link emailed to you.",
  robots: { index: false, follow: false },
};

export default function FvWirePrivatePage() {
  return (
    <div className="mx-auto flex min-h-[70vh] max-w-lg flex-col items-center justify-center px-4 text-center">
      <h1 className="text-2xl font-semibold text-slate-900">Private Quote Portal</h1>
      <p className="mt-3 text-sm leading-6 text-slate-600">Please use the quote link emailed to you.</p>
      <p className="mt-6 text-sm font-medium text-slate-500">{FV_WIRE_BRAND.domain}</p>
    </div>
  );
}
