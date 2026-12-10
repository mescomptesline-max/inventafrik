"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { LOCALES } from "@/lib/constants";

export function LocaleSwitcher({ current }: { current: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function change(locale: string) {
    if (locale === current || busy) return;
    setBusy(true);
    await fetch("/api/locale", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ locale }), credentials: "same-origin" });
    router.refresh();
    setBusy(false);
  }
  return (
    <div role="group" aria-label="Language" className="inline-flex rounded-xl border border-line bg-white p-0.5">
      {LOCALES.map((l) => (
        <button key={l} type="button" onClick={() => change(l)} aria-pressed={l === current} lang={l}
          className={`min-h-8 rounded-lg px-3 text-xs font-bold uppercase transition ${l === current ? "bg-brand text-white" : "text-brand hover:bg-brand-50"}`}>
          {l}
        </button>
      ))}
    </div>
  );
}
