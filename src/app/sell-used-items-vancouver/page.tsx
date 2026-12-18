import { LocalLandingPage } from "@/components/seo/LocalLandingPage";
import { localLandingPage } from "@/content/local-landing-pages";
import { localLandingMetadata } from "@/lib/seo";

const page = localLandingPage("sell-used-items-vancouver");
export const metadata = localLandingMetadata(page);
export default function Page() { return <LocalLandingPage page={page} />; }
