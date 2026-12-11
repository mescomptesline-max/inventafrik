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


const wizardCopy = {
  fr: {
    steps: [
      ["Informations essentielles", "Présentez votre invention en quelques mots."],
      ["Description de l’invention", "Expliquez le problème, votre solution et son fonctionnement."],
      ["Vos besoins et partenariats", "Indiquez le type d’accompagnement que vous recherchez."],
      ["Propriété intellectuelle", "Précisez les éléments utiles concernant la protection de votre invention."],
      ["Vérification et enregistrement", "Relisez les informations avant d’enregistrer votre brouillon."],
    ],
    select: "{copy.select}", previous: "Précédent", next: "Continuer", finish: "Enregistrer le brouillon",
    review: "{copy.review}",
    saving: "Enregistrement en cours…", saved: "✓ Brouillon enregistré", failed: "Échec de sauvegarde", local: "Brouillon local en cours",
    footer: "{copy.footer}",
    wait: "La sauvegarde automatique est en cours. Patientez quelques secondes puis réessayez.",
    titleMin: "Le titre doit contenir au moins 3 caractères.", summaryMin: "Le résumé doit contenir au moins 20 caractères.",
    missing: "Veuillez renseigner :", createError: "Impossible de créer le brouillon.", saveError: "La sauvegarde a échoué.",
    finalError: "Impossible d’enregistrer le brouillon.", genericError: "Erreur de sauvegarde.",
  },
  en: {
    steps: [
      ["Essential information", "Introduce your invention in a few words."],
      ["Invention description", "Explain the problem, your solution and how it works."],
      ["Needs and partnerships", "Tell us what kind of support you are looking for."],
      ["Intellectual property", "Provide relevant information about protecting your invention."],
      ["Review and save", "Review your information before saving your draft."],
    ],
    select: "— Select —", previous: "Previous", next: "Continue", finish: "Save draft",
    review: "Review the key information before finishing. Your invention will be saved as a draft and will not be published automatically.",
    saving: "Saving…", saved: "✓ Draft saved", failed: "Save failed", local: "Local draft in progress",
    footer: "Automatic saving starts once the essential information is complete. You can leave and resume this draft in the same browser.",
    wait: "An automatic save is in progress. Wait a few seconds and try again.",
    titleMin: "The title must contain at least 3 characters.", summaryMin: "The summary must contain at least 20 characters.",
    missing: "Please complete:", createError: "Unable to create the draft.", saveError: "Saving failed.",
    finalError: "Unable to save the draft.", genericError: "A saving error occurred.",
  },
} as const;

const emptyValue = (field: Field): string | boolean => {
  if (field.type === "checkbox") return Boolean(field.defaultValue);
  return String(field.defaultValue ?? "");
};

export function InventionWizard({ fields, locale }: Props) {
  const router = useRouter();
  const isEn = locale.startsWith("en");
  const copy = isEn ? wizardCopy.en : wizardCopy.fr;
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
          if (!created.ok || !data.id) throw new Error(data.error?.message ?? copy.createError);
          setDraftId(data.id);
        } else {
          const saved = await fetch(`/api/inventions/${draftId}`, {
            method: "PUT", credentials: "same-origin",
            headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
          });
          if (!saved.ok) {
            const data = await saved.json().catch(() => ({}));
            throw new Error(data.error?.message ?? copy.saveError);
          }
        }
        setSaveState("saved");
      } catch (e) {
        setSaveState("error");
        setError(e instanceof Error ? e.message : copy.genericError);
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
        setError(`${copy.missing} ${field.label}.`);
        return false;
      }
      if (field.name === "title" && String(value).trim().length < 3) {
        setError(copy.titleMin); return false;
      }
      if (field.name === "summary" && String(value).trim().length < 20) {
        setError(copy.summaryMin); return false;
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
      setError(copy.wait);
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
      if (!response.ok || (!draftId && !data.id)) throw new Error(data.error?.message ?? copy.finalError);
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
  return (
    <div className="space-y-6">
      <div className="card space-y-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><p className="text-sm font-bold text-brand">{isEn ? `Step ${step + 1} of ${groups.length}` : `Étape ${step + 1} sur ${groups.length}`}</p><h2 className="text-xl font-bold text-brand">{copy.steps[step][0]}</h2><p className="mt-1 text-sm text-muted">{copy.steps[step][1]}</p></div>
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
            {saveState === "saving" ? <span className="text-muted">{copy.saving}</span> : saveState === "saved" ? <span className="font-semibold text-leaf-700">{copy.saved}</span> : saveState === "error" ? <span className="text-danger">{copy.failed}</span> : <span className="text-muted">{copy.local}</span>}
            {error && <p className="mt-1 text-danger">{error}</p>}
          </div>
          <div className="flex gap-2">
            {step > 0 && <button type="button" className="btn-outline" onClick={() => { setError(""); setStep((s) => s - 1); }}>{copy.previous}</button>}
            {step < groups.length - 1 ? <button type="button" className="btn-primary" onClick={() => { if (validateStep()) setStep((s) => s + 1); }}>{copy.next}</button> : <button type="button" className="btn-accent" onClick={finish} disabled={saveState === "saving"}>{copy.finish}</button>}
          </div>
        </div>
      </div>
      <p className="text-xs text-muted">La sauvegarde automatique démarre dès que les informations essentielles sont complétées. Vous pouvez quitter et reprendre ce brouillon sur ce même navigateur.</p>
    </div>
  );
}
