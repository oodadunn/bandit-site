import { Suspense } from "react";
import AdminLoginClient from "../AdminLoginClient";

export default function AdminLoginAliasPage() {
  return (
    <Suspense fallback={<div className="min-h-screen" style={{ backgroundColor: "var(--bg-primary)" }} />}>
      <AdminLoginClient />
    </Suspense>
  );
}
