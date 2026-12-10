"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useLabels } from "./ClientLabels";

type Props = {
  url: string; method?: "POST" | "PUT" | "PATCH" | "DELETE"; body?: Record<string, unknown>; label: string;
  variant?: "primary" | "danger" | "outline" | "ghost" | "accent"; small?: boolean;
  confirm?: string; prompt?: { name: string; label: string; required?: boolean };
  redirectTo?: string; hardRedirect?: boolean; refresh?: boolean; className?: string;
};

const VARIANT = { primary: "btn-primary", danger: "btn-danger", outline: "btn-outline", ghost: "btn-ghost", accent: "btn-accent" } as const;

/** One-click API action with an optional confirmation dialog (and optional reason prompt) before any sensitive operation. */
export function ActionButton({ url, method = "POST", body, label, variant = "outline", small = true, confirm, prompt, redirectTo, hardRedirect, refresh = true, className }: Props) {
  const L = useLabels();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState("");

  async function run() {
    if (prompt?.required && !reason.trim()) { setError(L.invalid); return; }
    setBusy(true); setError(null);
    try {
      const payload = { ...(body ?? {}), ...(prompt ? { [prompt.name]: reason.trim() } : {}) };
      const res = await fetch(url, {
        method, credentials: "same-origin",
        headers: method === "DELETE" && !body && !prompt ? undefined : { "Content-Type": "application/json" },
        body: method === "DELETE" && !body && !prompt ? undefined : JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: { message: string }; redirect?: string };
      if (!res.ok) {
        if (res.status === 401) { window.location.href = "/login?expired=1"; return; }
        setError(data.error?.message ?? L.serverError);
        return;
      }
      setOpen(false); setReason("");
      if (redirectTo) {
        if (hardRedirect) window.location.assign(redirectTo); else { router.push(redirectTo); router.refresh(); }
      } else if (refresh) router.refresh();
    } catch {
      setError(L.serverError);
    } finally {
      setBusy(false);
    }
  }

  const needsDialog = Boolean(confirm || prompt);
  return (
    <>
      <button type="button" disabled={busy} onClick={() => (needsDialog ? setOpen(true) : run())} className={`${VARIANT[variant]} ${small ? "btn-sm" : ""} ${className ?? ""}`}>
        {busy && !open ? L.loading : label}
      </button>
      {!needsDialog && error && <span role="alert" className="ml-2 text-xs font-medium text-danger">{error}</span>}
      {open && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-brand/40 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="dlg-title"
          onKeyDown={(e) => e.key === "Escape" && setOpen(false)}>
          <div className="card w-full max-w-md space-y-4 p-6 animate-fade-up">
            <h2 id="dlg-title" className="text-lg">{L.confirmTitle}</h2>
            {confirm && <p className="text-sm text-ink/80">{confirm}</p>}
            {prompt && (
              <div>
                <label htmlFor="dlg-reason" className="label">{prompt.label}</label>
                <textarea id="dlg-reason" className="input" value={reason} onChange={(e) => setReason(e.target.value)} autoFocus />
              </div>
            )}
            {error && <p role="alert" className="rounded-lg bg-danger-50 px-3 py-2 text-sm text-danger">{error}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-outline btn-sm" onClick={() => { setOpen(false); setError(null); }}>{L.cancel}</button>
              <button type="button" disabled={busy} className={`${variant === "danger" ? "btn-danger" : "btn-primary"} btn-sm`} onClick={run}>{busy ? L.loading : L.confirm}</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
