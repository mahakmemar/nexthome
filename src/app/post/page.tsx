import { PostWizard } from "@/components/PostWizard";
import { getSessionUser } from "@/lib/session";
import { getPreviousPickupLocation } from "@/lib/previous-pickup-location";

export default async function PostPage() {
  const user = await getSessionUser();
  const previousLocation = await getPreviousPickupLocation(user?.id ?? null);
  return <PostWizard key={user?.id ?? "guest"} signedIn={!!user} accountId={user?.id ?? null} previousLocation={previousLocation} />;
}
