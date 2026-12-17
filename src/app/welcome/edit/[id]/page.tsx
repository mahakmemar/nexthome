import { GuestAdEditor } from "@/components/GuestAdEditor";
export const metadata = { title: "Edit your guest ad | SwapCommunity", robots: { index: false, follow: false }, referrer: "no-referrer" as const };
export default async function GuestEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <GuestAdEditor key={id} draftId={id} />;
}
