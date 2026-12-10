"use client";
import { LogOut } from "lucide-react";
import { useState } from "react";

export function LogoutButton({ label }: { label: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <button type="button" className="btn-ghost btn-sm" disabled={busy} onClick={async () => {
      setBusy(true);
      await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" });
      window.location.assign("/login?out=1");
    }}>
      <LogOut className="size-4" aria-hidden />{label}
    </button>
  );
}
