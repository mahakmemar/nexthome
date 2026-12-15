import { PostWizard } from "@/components/PostWizard";
import { getSessionUser } from "@/lib/session";
export default async function PostPage() { return <PostWizard signedIn={!!await getSessionUser()} />; }
