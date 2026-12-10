"use client";
import { Heart } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useLabels } from "./ClientLabels";

export function FavoriteButton({ inventionId, initial, addLabel, removeLabel }: { inventionId: string; initial: boolean; addLabel: string; removeLabel: string }) {
  const L = useLabels();
  const router = useRouter();
  const [fav, setFav] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function toggle() {
    setBusy(true); setErr(null);
    const res = await fetch("/api/favorites", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ inventionId }), credentials: "same-origin" });
    if (res.status === 401) { window.location.href = "/login?expired=1"; return; }
    const data = await res.json().catch(() => ({}));
    if (res.ok) { setFav(Boolean(data.favorited)); router.refresh(); } else setErr(data.error?.message ?? L.serverError);
    setBusy(false);
  }
  return (
    <>
      <button type="button" onClick={toggle} disabled={busy} aria-pressed={fav} className={fav ? "btn-accent" : "btn-outline"}>
        <Heart className={`size-4 ${fav ? "fill-current" : ""}`} aria-hidden />
        {fav ? removeLabel : addLabel}
      </button>
      {err && <span role="alert" className="text-xs text-danger">{err}</span>}
    </>
  );
}
