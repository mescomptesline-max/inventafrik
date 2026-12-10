"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useLabels } from "./ClientLabels";

/** Select that PATCHes the API after a native confirmation (used for sensitive changes such as roles). */
export function InlineSelect({ url, name, value, options, confirm, extra, ariaLabel }: {
  url: string; name: string; value: string; options: { value: string; label: string }[]; confirm: string; extra?: Record<string, string>; ariaLabel: string;
}) {
  const L = useLabels();
  const router = useRouter();
  const [v, setV] = useState(value);
  const [err, setErr] = useState<string | null>(null);
  async function change(next: string) {
    if (next === v) return;
    if (!window.confirm(confirm)) return;
    const res = await fetch(url, { method: "PATCH", headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify({ ...extra, [name]: next }) });
    if (res.ok) { setV(next); setErr(null); router.refresh(); } else setErr(((await res.json().catch(() => ({}))) as { error?: { message: string } }).error?.message ?? L.serverError);
  }
  return (
    <span>
      <select className="input !min-h-9 !py-1 text-xs" value={v} aria-label={ariaLabel} onChange={(e) => change(e.target.value)}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      {err && <span role="alert" className="block text-xs text-danger">{err}</span>}
    </span>
  );
}
