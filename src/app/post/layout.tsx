import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/session";

// Posting needs an account: anyone logged out is sent to log in, then brought back here.
export default async function PostLayout({ children }: { children: React.ReactNode }) {
  if (!(await getSessionUser())) redirect("/login?next=/post");
  return children;
}
