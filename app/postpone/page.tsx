import type { Metadata } from "next";
import PostponeClient from "./PostponeClient";

export const metadata: Metadata = {
  title: "Postpone shipment",
  robots: { index: false, follow: false },
};

export default async function PostponePage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  return (
    <div className="bg-[#0A0A0A] py-16">
      <div className="container-site max-w-2xl">
        <div className="badge-green mb-4">Auto-delivery</div>
        <h1 className="text-4xl font-black text-white mb-4">Postpone this shipment</h1>
        <p className="text-gray-400 mb-8">
          Use the link from your 1-week reminder email. No login is required. Postpone or skip this shipment, or take no action and the order ships automatically on the scheduled date using your saved payment method.
        </p>
        <PostponeClient token={token ?? ""} />
      </div>
    </div>
  );
}
