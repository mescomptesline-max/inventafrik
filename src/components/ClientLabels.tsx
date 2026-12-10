"use client";
import { createContext, useContext, type ReactNode } from "react";

export type Labels = {
  confirm: string; cancel: string; confirmTitle: string; loading: string; invalid: string; saved: string; done: string;
  serverError: string; close: string; send: string; locale: string; read: string; sent: string; attachment: string; write: string;
  attach: string; noMessages: string; sessionExpired: string;
};
const Ctx = createContext<Labels | null>(null);

/** Translated strings needed by client components, injected once from the server (no client-side dictionary bundle). */
export function ClientLabels({ labels, children }: { labels: Labels; children: ReactNode }) {
  return <Ctx.Provider value={labels}>{children}</Ctx.Provider>;
}
export function useLabels(): Labels {
  const l = useContext(Ctx);
  if (!l) throw new Error("ClientLabels provider missing");
  return l;
}
