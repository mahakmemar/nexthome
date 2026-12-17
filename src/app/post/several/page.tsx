import { BatchPostWizard } from "@/components/BatchPostWizard";
import { getSessionUser } from "@/lib/session";
import { getPreviousPickupLocation } from "@/lib/previous-pickup-location";

export default async function PostSeveralPage() {
  const user = await getSessionUser();
  const previousLocation = await getPreviousPickupLocation(user?.id ?? null);
  return <BatchPostWizard key={user?.id ?? "guest"} signedIn={!!user} accountId={user?.id ?? null} previousLocation={previousLocation} />;
}
