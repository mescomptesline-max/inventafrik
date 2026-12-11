"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Field } from "@/components/ApiForm";

type Values = Record<string, string | boolean>;
type Props = { fields: Field[]; locale: string };

const groups = [
  { title: "Informations essentielles", hint: "Présentez votre invention en quelques mots.", names: ["title", "summary", "domainId", "stage", "country", "city"] },
  { title: "Description de l’invention", hint: "Expliquez le problème, votre solution et son fonctionnement.", names: ["description", "problem", "solution", "technicalSpecs", "applicationField", "keywords"] },
  { title: "Vos besoins et partenariats", hint: "Indiquez le type d’accompagnement que vous recherchez.", names: ["needsFinancing", "financingAmountUsd", "needsPartnership", "needsLicense", "needsManufacturer", "needsDistributor", "needsResearch", "needsDetails", "licenseTerms"] },
  { title: "Propriété intellectuelle", hint: "Précisez les éléments utiles concernant la protection de votre invention.", names: ["ipDeclaration"] },
  { title: "Vérification et enregistrement", hint: "Relisez les informations avant d’enregistrer votre brouillon.", names: [] },
];

const emptyValue = (field: Field): string | boolean => {
  if (field.type === "checkbox") return Boolean(field.defaultValue);
  return String(field.defaultValue ?? "");
};

export function InventionWizard({ fields, locale }: Props) {
  const router = useRouter();
  const storageKey = "inventafrik:new-invention-draft:v1";
  const [values, setValues] = useState<Values>(() => Object.fromEntries(fields.map((f) => [f.name, emptyValue(f)])));
  const [step, setStep] = useState(0);
  const [draftId, setDraftId] = useState("");
  const [saveState, setSaveState] = useState<"local" | "saving" | "saved" | "error">("local");
  const [hydrated, setHydrated] = useState(false);
  const [error, setError] = useState("");
  const saveInFlight = useRef(false);
  const saveAgain = useRef(false);
  const [saveRevision, setSaveRevision] = useState(0);

  const fieldMap = useMemo(() => new Map(fields.map((f) => [f.name, f])), [fields]);
  const visibleFields = groups[step].names.map((name) => fieldMap.get(name)).filter((f): f is Field => Boolean(f));

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw) {
        const saved = JSON.parse(raw) as { values?: Values; draftId?: string; step?: number };
        if (saved.values) setValues((current) => ({ ...current, ...saved.values }));
        if (saved.draftId) setDraftId(saved.draftId);
        if (typeof saved.step === "number") setStep(Math.min(Math.max(saved.step, 0), groups.length - 1));
      }
    } catch { /* Ignore an unavailable or invalid local draft. */ }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try { window.localStorage.setItem(storageKey, JSON.stringify({ values, draftId, step })); } catch { /* Storage may be disabled. */ }
  }, [values, draftId, step, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    const title = String(values.title ?? "").trim();
    const summary = String(values.summary ?? "").trim();
    const country = String(values.country ?? "").trim();
    const stage = String(values.stage ?? "").trim();
    if (title.length < 3 || summary.length < 20 || !country || !stage) return;

    const timer = window.setTimeout(async () => {
      if (saveInFlight.current) { saveAgain.current = true; return; }
      saveInFlight.current = true;
      setSaveState("saving");
      setError("");
      const payload: Record<string, unknown> = {};
      for (const field of fields) {
        const value = values[field.name] ?? emptyValue(field);
        payload[field.name] = field.type === "checkbox" ? Boolean(value) : value;
      }
      try {
        if (!draftId) {
          const created = await fetch("/api/inventions", {
            method: "POST", credentials: "same-origin",
            headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
          });
          const data = await created.json();
          if (!created.ok || !data.id) throw new Error(data.error?.message ?? "Impossible de créer le brouillon.");
          setDraftId(data.id);
        } else {
          const saved = await fetch(`/api/inventions/${draftId}`, {
            method: "PUT", credentials: "same-origin",
            headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
          });
          if (!saved.ok) {
            const data = await saved.json().catch(() => ({}));
            throw new Error(data.error?.message ?? "La sauvegarde a échoué.");
          }
        }
        setSaveState("saved");
      } catch (e) {
        setSaveState("error");
        setError(e instanceof Error ? e.message : "Erreur de sauvegarde.");
      } finally {
        saveInFlight.current = false;
        if (saveAgain.current) {
          saveAgain.current = false;
          setSaveRevision((revision) => revision + 1);
        }
      }
    }, 900);
    return () => window.clearTimeout(timer);
  }, [values, draftId, fields, hydrated, saveRevision]);

  function update(name: string, value: string | boolean) {
    setValues((current) => ({ ...current, [name]: value }));
    setSaveState("local");
  }

  function validateStep() {
    const required = visibleFields.filter((f) => f.required);
    for (const field of required) {
      const value = values[field.name];
      if (value === "" || value == null || value === false) {
        setError(`Veuillez renseigner : ${field.label}.`);
        return false;
      }
      if (field.name === "title" && String(value).trim().length < 3) {
        setError("Le titre doit contenir au moins 3 caractères."); return false;
      }
      if (field.name === "summary" && String(value).trim().length < 20) {
        setError("Le résumé doit contenir au moins 20 caractères."); return false;
      }
    }
    setError("");
    return true;
  }

  function renderField(field: Field) {
    const value = values[field.name] ?? emptyValue(field);
    const wide = field.wide || field.type === "textarea" || field.type === "checkbox" ? "sm:col-span-2" : "";
    if (field.type === "checkbox") return (
      <label key={field.name} className={`flex items-start gap-3 rounded-xl border border-line p-4 text-sm ${wide}`}>
        <input type="checkbox" checked={Boolean(value)} onChange={(e) => update(field.name, e.target.checked)} className="mt-0.5 size-5 accent-brand" />
        <span className="font-semibold text-brand">{field.label}</span>
      </label>
    );
    return (
      <div key={field.name} className={wide}>
        <label className="label" htmlFor={`wizard-${field.name}`}>{field.label}{field.required && <span className="text-danger"> *</span>}</label>
        {field.type === "textarea" ? (
          <textarea id={`wizard-${field.name}`} className="input min-h-28" rows={field.rows ?? 4} maxLength={field.maxLength} value={String(value)} onChange={(e) => update(field.name, e.target.value)} />
        ) : field.type === "select" ? (
          <select id={`wizard-${field.name}`} className="input" value={String(value)} onChange={(e) => update(field.name, e.target.value)}>
            <option value="">— Sélectionner —</option>
            {field.options?.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        ) : (
          <input id={`wizard-${field.name}`} className="input" type={field.type === "number" ? "number" : "text"} min={field.type === "number" ? 0 : undefined} maxLength={field.maxLength} value={String(value)} onChange={(e) => update(field.name, e.target.value)} />
        )}
        {field.hint && <p className="hint">{field.hint}</p>}
        {field.maxLength && field.type === "textarea" && <p className="hint text-right">{String(value).length}/{field.maxLength}</p>}
      </div>
    );
  }

  async function finish() {
    if (saveInFlight.current) {
      setError("La sauvegarde automatique est en cours. Patientez quelques secondes puis réessayez.");
      return;
    }
    setSaveState("saving");
    const payload: Record<string, unknown> = {};
    for (const field of fields) {
      const value = values[field.name] ?? emptyValue(field);
      payload[field.name] = field.type === "checkbox" ? Boolean(value) : value;
    }
    try {
      const response = await fetch(draftId ? `/api/inventions/${draftId}` : "/api/inventions", {
        method: draftId ? "PUT" : "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || (!draftId && !data.id)) throw new Error(data.error?.message ?? "Impossible d’enregistrer le brouillon.");
      const savedId = draftId || data.id;
      window.localStorage.removeItem(storageKey);
      router.push(`/dashboard/inventions/${savedId}`);
      router.refresh();
    } catch (e) {
      setSaveState("error");
      setError(e instanceof Error ? e.message : "Erreur de sauvegarde.");
    }
  }

  const progress = Math.round(((step + 1) / groups.length) * 100);
  const isEn = locale.startsWith("en");
  return (
    <div className="space-y-6">
      <div className="card space-y-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><p className="text-sm font-bold text-brand">{isEn ? `Step ${step + 1} of ${groups.length}` : `Étape ${step + 1} sur ${groups.length}`}</p><h2 className="text-xl font-bold text-brand">{groups[step].title}</h2><p className="mt-1 text-sm text-muted">{groups[step].hint}</p></div>
          <span className="rounded-full bg-brand-50 px-3 py-1.5 text-xs font-bold text-brand">{progress}%</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-leaf transition-all" style={{ width: `${progress}%` }} /></div>
        <div className="grid grid-cols-5 gap-1.5">
          {groups.map((item, index) => <button key={item.title} type="button" onClick={() => { if (index <= step) setStep(index); }} aria-label={item.title} className={`h-2 rounded-full ${index <= step ? "bg-leaf" : "bg-line"}`} />)}
        </div>
        {step < groups.length - 1 ? (
          <div className="grid gap-5 sm:grid-cols-2">{visibleFields.map(renderField)}</div>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-muted">Vérifiez les principales informations avant de terminer. Votre invention sera enregistrée comme brouillon et ne sera pas publiée automatiquement.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              {fields.filter((f) => ["title", "summary", "domainId", "stage", "country", "city", "description", "problem", "solution", "needsDetails", "ipDeclaration"].includes(f.name)).map((f) => (
                <div key={f.name} className="rounded-xl border border-line p-3"><p className="text-xs font-bold text-muted">{f.label}</p><p className="mt-1 whitespace-pre-wrap text-sm text-brand">{String(values[f.name] || "—")}</p></div>
              ))}
            </div>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          <div className="text-xs" role="status">
            {saveState === "saving" ? <span className="text-muted">Enregistrement en cours…</span> : saveState === "saved" ? <span className="font-semibold text-leaf-700">✓ Brouillon enregistré</span> : saveState === "error" ? <span className="text-danger">Échec de sauvegarde</span> : <span className="text-muted">Brouillon local en cours</span>}
            {error && <p className="mt-1 text-danger">{error}</p>}
          </div>
          <div className="flex gap-2">
            {step > 0 && <button type="button" className="btn-outline" onClick={() => { setError(""); setStep((s) => s - 1); }}>Précédent</button>}
            {step < groups.length - 1 ? <button type="button" className="btn-primary" onClick={() => { if (validateStep()) setStep((s) => s + 1); }}>Continuer</button> : <button type="button" className="btn-accent" onClick={finish} disabled={saveState === "saving"}>Enregistrer le brouillon</button>}
          </div>
        </div>
      </div>
      <p className="text-xs text-muted">La sauvegarde automatique démarre dès que les informations essentielles sont complétées. Vous pouvez quitter et reprendre ce brouillon sur ce même navigateur.</p>
    </div>
  );
}
