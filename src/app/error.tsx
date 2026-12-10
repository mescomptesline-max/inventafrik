"use client";
import Link from "next/link";
import { useLabels } from "@/components/ClientLabels";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const L = useLabels();
  return (
    <main className="grid min-h-[70vh] place-items-center px-6 text-center">
      <div className="max-w-md space-y-4">
        <h1 className="text-2xl">{L.serverError}</h1>
        <div className="flex justify-center gap-3">
          <button className="btn-primary" onClick={() => reset()}>↻</button>
          <Link href="/" className="btn-outline">InventAfrik</Link>
        </div>
      </div>
    </main>
  );
}
