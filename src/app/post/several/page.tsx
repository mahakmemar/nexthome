import { BatchPostWizard } from "@/components/BatchPostWizard";
import { getSessionUser } from "@/lib/session";
export default async function PostSeveralPage() { return <BatchPostWizard signedIn={!!await getSessionUser()} />; }
