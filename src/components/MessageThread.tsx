"use client";
import { Paperclip, Send, Check, CheckCheck } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useLabels } from "./ClientLabels";

type Att = { id: string; filename: string; size: number; mime: string };
type Msg = { id: string; body: string; mine: boolean; createdAt: string; attachments: Att[] };
type Thread = { messages: Msg[]; otherLastReadAt: string | null };

export function MessageThread({ conversationId, initial }: { conversationId: string; initial: Thread }) {
  const L = useLabels();
  const [msgs, setMsgs] = useState<Msg[]>(initial.messages);
  const [otherRead, setOtherRead] = useState<string | null>(initial.otherLastReadAt);
  const [body, setBody] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const last = useRef<string | null>(initial.messages.at(-1)?.createdAt ?? null);

  const markRead = useCallback(() => { void fetch(`/api/conversations/${conversationId}/read`, { method: "POST", credentials: "same-origin" }); }, [conversationId]);

  const poll = useCallback(async () => {
    const q = last.current ? `?after=${encodeURIComponent(last.current)}` : "";
    const res = await fetch(`/api/conversations/${conversationId}${q}`, { credentials: "same-origin", cache: "no-store" });
    if (res.status === 401) { window.location.href = "/login?expired=1"; return; }
    if (!res.ok) return;
    const data = (await res.json()) as Thread;
    setOtherRead(data.otherLastReadAt);
    if (data.messages.length) {
      setMsgs((cur) => [...cur, ...data.messages.filter((m) => !cur.some((c) => c.id === m.id))]);
      last.current = data.messages.at(-1)!.createdAt;
      if (data.messages.some((m) => !m.mine)) markRead();
    }
  }, [conversationId, markRead]);

  useEffect(() => { markRead(); }, [markRead]);
  useEffect(() => {
    const id = setInterval(() => { if (document.visibilityState === "visible") void poll(); }, 8000);
    return () => clearInterval(id);
  }, [poll]);
  useEffect(() => { bottom.current?.scrollIntoView({ block: "end" }); }, [msgs.length]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim() && !file) return;
    setBusy(true); setError(null);
    const fd = new FormData();
    fd.set("body", body);
    if (file) fd.set("file", file);
    const res = await fetch(`/api/conversations/${conversationId}`, { method: "POST", body: fd, credentials: "same-origin" });
    if (res.status === 401) { window.location.href = "/login?expired=1"; return; }
    if (res.ok) {
      setBody(""); setFile(null); if (fileInput.current) fileInput.current.value = "";
      await poll();
    } else setError(((await res.json().catch(() => ({}))) as { error?: { message: string } }).error?.message ?? L.serverError);
    setBusy(false);
  }

  const fmt = (d: string) => new Intl.DateTimeFormat(L.locale, { dateStyle: "short", timeStyle: "short" }).format(new Date(d));
  const lastMine = [...msgs].reverse().find((m) => m.mine);

  return (
    <div className="card flex h-[70vh] min-h-[420px] flex-col overflow-hidden">
      <div className="flex-1 space-y-3 overflow-y-auto bg-ivory/60 p-4" aria-live="polite">
        {msgs.length === 0 && <p className="py-10 text-center text-sm text-muted">{L.noMessages}</p>}
        {msgs.map((m) => {
          const read = m.mine && otherRead && new Date(otherRead) >= new Date(m.createdAt);
          return (
            <div key={m.id} className={`flex ${m.mine ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm shadow-sm sm:max-w-[70%] ${m.mine ? "rounded-br-md bg-brand text-white" : "rounded-bl-md bg-white text-ink"}`}>
                {m.body && <p className="whitespace-pre-wrap break-words">{m.body}</p>}
                {m.attachments.map((a) => (
                  <a key={a.id} href={`/api/files/attachment/${a.id}`} className={`mt-1 flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-semibold underline ${m.mine ? "bg-white/15" : "bg-brand-50 text-brand"}`}>
                    <Paperclip className="size-3.5 shrink-0" aria-hidden /><span className="truncate">{a.filename}</span>
                  </a>
                ))}
                <p className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${m.mine ? "text-white/70" : "text-muted"}`}>
                  {fmt(m.createdAt)}
                  {m.mine && (m.id === lastMine?.id || read) && (read ? <><CheckCheck className="size-3" aria-hidden />{L.read}</> : <><Check className="size-3" aria-hidden />{L.sent}</>)}
                </p>
              </div>
            </div>
          );
        })}
        <div ref={bottom} />
      </div>
      <form onSubmit={send} className="border-t border-line bg-white p-3">
        {error && <p role="alert" className="mb-2 text-xs font-medium text-danger">{error}</p>}
        {file && <p className="mb-2 truncate text-xs text-muted">📎 {file.name}</p>}
        <div className="flex items-end gap-2">
          <label className="btn-outline btn-sm cursor-pointer !min-h-11" title={L.attach}>
            <Paperclip className="size-4" aria-hidden /><span className="sr-only">{L.attach}</span>
            <input ref={fileInput} type="file" className="sr-only" accept="application/pdf,image/jpeg,image/png,image/webp,text/plain" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </label>
          <textarea className="input !min-h-11 flex-1 !py-2.5" rows={1} value={body} maxLength={5000} placeholder={L.write} aria-label={L.write} onChange={(e) => setBody(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }} />
          <button type="submit" disabled={busy} className="btn-primary !min-h-11"><Send className="size-4" aria-hidden /><span className="sr-only">{L.send}</span></button>
        </div>
      </form>
    </div>
  );
}
