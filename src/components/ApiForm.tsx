"use client";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useLabels } from "./ClientLabels";

export type Option = { value: string; label: string };
export type Field = {
  name: string; label: string;
  type?: "text" | "email" | "password" | "textarea" | "number" | "select" | "checkbox" | "checkboxes" | "file" | "hidden" | "url";
  options?: Option[]; required?: boolean; minLength?: number; placeholder?: string; hint?: string; rows?: number; accept?: string; multiple?: boolean;
  defaultValue?: string | number | boolean | string[] | null; wide?: boolean; maxLength?: number; autoComplete?: string;
};

type Props = {
  action: string; method?: "POST" | "PUT" | "PATCH" | "DELETE"; fields: Field[]; submitLabel: string;
  successMessage?: string; redirectTo?: string; hardRedirect?: boolean; refresh?: boolean; resetOnSuccess?: boolean;
  extra?: Record<string, string>; columns?: 1 | 2; submitVariant?: "primary" | "accent"; inline?: boolean;
};

type Result = { ok: boolean; message: string; fields: Record<string, string> };

export function ApiForm({
  action, method = "POST", fields, submitLabel, successMessage, redirectTo, hardRedirect, refresh = true, resetOnSuccess,
  extra, columns = 1, submitVariant = "primary", inline,
}: Props) {
  const L = useLabels();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const hasFile = fields.some((f) => f.type === "file");

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setBusy(true); setResult(null);
    try {
      const fd = new FormData(form);
      for (const [k, v] of Object.entries(extra ?? {})) fd.set(k, v);
      let init: RequestInit;
      if (hasFile) {
        init = { method, body: fd };
      } else {
        const body: Record<string, unknown> = { ...(extra ?? {}) };
        for (const f of fields) {
          if (f.type === "checkbox") body[f.name] = fd.get(f.name) === "on";
          else if (f.type === "checkboxes") body[f.name] = fd.getAll(f.name);
          else if (f.type !== "file") body[f.name] = fd.get(f.name) ?? "";
        }
        init = { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
      }
      const res = await fetch(action, { ...init, credentials: "same-origin" });
      const data = (await res.json().catch(() => ({}))) as { error?: { message: string; fields?: Record<string, string> }; redirect?: string; id?: string };
      if (!res.ok) {
        if (res.status === 401 && action !== "/api/auth/login") { window.location.href = "/login?expired=1"; return; }
        const fe = data.error?.fields ?? {};
        setResult({ ok: false, message: data.error?.message ?? L.serverError, fields: Object.fromEntries(Object.entries(fe).filter(([k]) => k !== "retryAfter")) });
        return;
      }
      setResult({ ok: true, message: successMessage ?? L.saved, fields: {} });
      if (resetOnSuccess) form.reset();
      const target = redirectTo === "response" ? data.redirect : redirectTo?.replace("{id}", data.id ?? "");
      if (target) {
        if (hardRedirect) window.location.assign(target);
        else { router.push(target); router.refresh(); }
      } else if (refresh) router.refresh();
    } catch {
      setResult({ ok: false, message: L.serverError, fields: {} });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5" noValidate={false} encType={hasFile ? "multipart/form-data" : undefined}>
      <div className={columns === 2 ? "grid gap-5 sm:grid-cols-2" : inline ? "flex flex-wrap items-end gap-3" : "space-y-5"}>
        {fields.map((f) => (
          <FieldInput key={f.name} f={f} error={result?.fields[f.name] ? L.invalid : undefined} />
        ))}
      </div>
      {result && (
        <p role={result.ok ? "status" : "alert"} className={`rounded-xl px-4 py-3 text-sm font-medium ${result.ok ? "bg-leaf-50 text-leaf-700" : "bg-danger-50 text-danger"}`}>
          {result.message}
        </p>
      )}
      <button type="submit" disabled={busy} className={submitVariant === "accent" ? "btn-accent" : "btn-primary"}>
        {busy ? L.loading : submitLabel}
      </button>
    </form>
  );
}

function FieldInput({ f, error }: { f: Field; error?: string }) {
  const id = `f-${f.name}`;
  const wrap = f.wide ? "sm:col-span-2" : "";
  if (f.type === "hidden") return <input type="hidden" name={f.name} defaultValue={String(f.defaultValue ?? "")} />;
  if (f.type === "checkbox") {
    return (
      <div className={wrap}>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" name={f.name} defaultChecked={Boolean(f.defaultValue)} required={f.required} className="mt-0.5 size-5 shrink-0 rounded border-line accent-brand" />
          <span><span className="font-semibold text-brand">{f.label}</span>{f.hint && <span className="hint block">{f.hint}</span>}</span>
        </label>
        {error && <p className="field-error">{error}</p>}
      </div>
    );
  }
  if (f.type === "checkboxes") {
    const sel = new Set(Array.isArray(f.defaultValue) ? f.defaultValue : []);
    return (
      <fieldset className={wrap}>
        <legend className="label">{f.label}</legend>
        <div className="flex flex-wrap gap-2">
          {f.options?.map((o) => (
            <label key={o.value} className="cursor-pointer">
              <input type="checkbox" name={f.name} value={o.value} defaultChecked={sel.has(o.value)} className="peer sr-only" />
              <span className="inline-block rounded-full border border-line bg-white px-3 py-1.5 text-xs font-semibold text-muted transition peer-checked:border-brand peer-checked:bg-brand peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-leaf">{o.label}</span>
            </label>
          ))}
        </div>
      </fieldset>
    );
  }
  const common = {
    id, name: f.name, required: f.required, minLength: f.minLength, placeholder: f.placeholder, maxLength: f.maxLength, autoComplete: f.autoComplete,
    "aria-invalid": error ? true : undefined, className: "input",
  };
  return (
    <div className={wrap}>
      <label htmlFor={id} className="label">{f.label}{f.required && <span className="text-danger"> *</span>}</label>
      {f.type === "textarea" ? (
        <textarea {...common} rows={f.rows ?? 5} defaultValue={String(f.defaultValue ?? "")} />
      ) : f.type === "select" ? (
        <select {...common} defaultValue={String(f.defaultValue ?? "")}>
          {!f.required && <option value="">—</option>}
          {f.required && f.defaultValue == null && <option value="" disabled>—</option>}
          {f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      ) : f.type === "file" ? (
        <input {...common} type="file" accept={f.accept} multiple={f.multiple} className="input file:mr-3 file:rounded-lg file:border-0 file:bg-brand-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-brand" />
      ) : (
        <input {...common} type={f.type ?? "text"} min={f.type === "number" ? 0 : undefined} defaultValue={f.defaultValue == null ? undefined : String(f.defaultValue)} />
      )}
      {f.hint && <p className="hint">{f.hint}</p>}
      {error && <p className="field-error">{error}</p>}
    </div>
  );
}
