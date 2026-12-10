import Link from "next/link";
import type { ReactNode } from "react";
import {
  Cpu, Droplets, Factory, FlaskConical, GraduationCap, Hammer, HeartPulse, Landmark, Leaf, Lightbulb, Recycle, Truck, Wheat, Zap,
  ChevronLeft, ChevronRight, Inbox,
} from "lucide-react";

const ICONS = {
  wheat: Wheat, "heart-pulse": HeartPulse, zap: Zap, cpu: Cpu, droplets: Droplets, factory: Factory, recycle: Recycle,
  "graduation-cap": GraduationCap, landmark: Landmark, truck: Truck, hammer: Hammer, lightbulb: Lightbulb, flask: FlaskConical, leaf: Leaf,
} as const;
export function DomainIcon({ name, className = "size-5" }: { name: string; className?: string }) {
  const I = ICONS[name as keyof typeof ICONS] ?? Lightbulb;
  return <I className={className} aria-hidden />;
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-2xl sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1.5 max-w-2xl text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function EmptyState({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="card grid place-items-center gap-3 px-6 py-14 text-center">
      <span className="grid size-14 place-items-center rounded-full bg-brand-50 text-brand"><Inbox className="size-6" aria-hidden /></span>
      <p className="text-base font-bold text-brand">{title}</p>
      {text && <p className="max-w-md text-sm text-muted">{text}</p>}
      {action}
    </div>
  );
}

export function StatCard({ label, value, icon, tone = "brand" }: { label: string; value: number | string; icon?: ReactNode; tone?: "brand" | "leaf" | "gold" }) {
  const tones = { brand: "bg-brand-50 text-brand", leaf: "bg-leaf-50 text-leaf-700", gold: "bg-gold-50 text-[#8a6a14]" };
  return (
    <div className="card flex items-center gap-4 p-5">
      {icon && <span className={`grid size-12 shrink-0 place-items-center rounded-xl ${tones[tone]}`}>{icon}</span>}
      <div className="min-w-0">
        <p className="text-2xl font-extrabold tabular-nums text-brand">{value}</p>
        <p className="truncate text-xs font-semibold text-muted">{label}</p>
      </div>
    </div>
  );
}

const TONE: Record<string, string> = {
  active: "badge-green", published: "badge-green", approved: "badge-green", accepted: "badge-green", succeeded: "badge-green", resolved: "badge-green",
  pending: "badge-gold", submitted: "badge-gold", in_review: "badge-gold", info_requested: "badge-gold", reviewing: "badge-gold", open: "badge-gold",
  suspended: "badge-red", rejected: "badge-red", failed: "badge-red", expired: "badge-red",
  draft: "badge-gray", archived: "badge-gray", withdrawn: "badge-gray", dismissed: "badge-gray", cancelled: "badge-gray",
};
export function StatusBadge({ status, label }: { status: string; label: string }) {
  return <span className={TONE[status] ?? "badge"}>{label}</span>;
}

export function qs(params: Record<string, string | number | boolean | undefined | null>) {
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "" && v !== false) u.set(k, String(v));
  const s = u.toString();
  return s ? `?${s}` : "";
}

export function Pagination({ page, pages, path, params, labels }: {
  page: number; pages: number; path: string; params: Record<string, string | undefined>; labels: { prev: string; next: string; page: string; of: string };
}) {
  if (pages <= 1) return null;
  const href = (p: number) => `${path}${qs({ ...params, page: p > 1 ? p : undefined })}`;
  return (
    <nav className="mt-8 flex items-center justify-center gap-3" aria-label="Pagination">
      {page > 1 ? <Link href={href(page - 1)} className="btn-outline btn-sm" rel="prev"><ChevronLeft className="size-4" aria-hidden />{labels.prev}</Link> : <span className="btn-outline btn-sm opacity-40"><ChevronLeft className="size-4" aria-hidden />{labels.prev}</span>}
      <span className="text-xs font-semibold text-muted">{labels.page} {page} {labels.of} {pages}</span>
      {page < pages ? <Link href={href(page + 1)} className="btn-outline btn-sm" rel="next">{labels.next}<ChevronRight className="size-4" aria-hidden /></Link> : <span className="btn-outline btn-sm opacity-40">{labels.next}<ChevronRight className="size-4" aria-hidden /></span>}
    </nav>
  );
}

export type Column<T> = { header: string; cell: (row: T) => ReactNode; className?: string };
export function DataTable<T>({ columns, rows, empty }: { columns: Column<T>[]; rows: T[]; empty: ReactNode }) {
  if (!rows.length) return <>{empty}</>;
  return (
    <div className="card overflow-hidden max-sm:border-0 max-sm:bg-transparent max-sm:shadow-none">
      <div className="overflow-x-auto">
        <table className="table-x">
          <thead><tr>{columns.map((c) => <th key={c.header} scope="col">{c.header}</th>)}</tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>{columns.map((c) => <td key={c.header} data-label={c.header} className={c.className}>{c.cell(r)}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function Alert({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "warn" | "success" }) {
  const c = { info: "bg-brand-50 text-brand", warn: "bg-gold-50 text-[#7a5d10]", success: "bg-leaf-50 text-leaf-700" }[tone];
  return <div role="note" className={`rounded-xl px-4 py-3 text-sm font-medium ${c}`}>{children}</div>;
}
