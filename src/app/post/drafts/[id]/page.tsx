import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/session";
import { draftDataSchema } from "@/lib/ad-drafts";
import { PostWizard } from "@/components/PostWizard";

export default async function ReviewDraftPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getSessionUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/post/drafts/${id}`)}`);
  const draft = await db.adDraft.findFirst({ where: { id, ownerId: user.id } });
  if (!draft) notFound();
  if (draft.publishedAdId) redirect(`/ads/${draft.publishedAdId}`);
  const data = draftDataSchema.parse(JSON.parse(draft.data));
  return <PostWizard signedIn accountId={user.id} key={id} draftId={id} initialData={data} />;
}
