import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq, ne } from "drizzle-orm";
import { ArrowLeft } from "lucide-react";
import { db } from "@/db";
import { conversationParticipants as cp, conversations, inventions, users } from "@/db/schema";
import { MessageThread } from "@/components/MessageThread";
import { requireUser } from "@/lib/auth";
import { getT } from "@/lib/i18n";
import { isParticipant, loadThread } from "@/lib/messaging";
import { uuid } from "@/lib/validation";

export const dynamic = "force-dynamic";

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser(["inventor", "investor", "partner"]);
  if (!uuid.safeParse(id).success || !(await isParticipant(id, user.id))) notFound();
  const { t } = await getT();
  const [other] = await db.select({ id: users.id, name: users.name }).from(cp).innerJoin(users, eq(users.id, cp.userId)).where(and(eq(cp.conversationId, id), ne(cp.userId, user.id))).limit(1);
  const [conv] = await db.select({ title: inventions.title, slug: inventions.slug }).from(conversations).leftJoin(inventions, eq(inventions.id, conversations.inventionId)).where(eq(conversations.id, id)).limit(1);
  const thread = await loadThread(id, user.id);
  return (
    <div className="space-y-4">
      <Link href="/dashboard/messages" className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:underline"><ArrowLeft className="size-4" aria-hidden />{t("dash.messages")}</Link>
      <div>
        <h1 className="text-2xl">{t("msg.with")} {other?.name}</h1>
        {conv?.title && <p className="text-sm text-muted">{t("msg.about")} <Link href={`/inventions/${conv.slug}`} className="font-semibold text-brand hover:underline">{conv.title}</Link></p>}
      </div>
      <MessageThread conversationId={id} initial={{
        otherLastReadAt: thread.otherLastReadAt?.toISOString() ?? null,
        messages: thread.messages.map((m) => ({ ...m, createdAt: m.createdAt.toISOString() })),
      }} />
    </div>
  );
}
