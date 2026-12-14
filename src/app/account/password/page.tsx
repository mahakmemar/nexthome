import Link from "next/link";
import { redirect } from "next/navigation";
import { ChevronLeftIcon } from "@heroicons/react/24/outline";
import { getSessionUser } from "@/lib/session";
import { ChangePasswordForm } from "@/components/ChangePasswordForm";

export const dynamic = "force-dynamic";

export default async function ChangePasswordPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/account/password");

  return (
    <div className="flex flex-col items-center px-4 py-8">
      <div className="w-full max-w-sm">
        <Link data-observe="navigation" data-observe-target="navigation.navigate.1" href="/account" className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-brand-blue">
          <ChevronLeftIcon className="h-4 w-4" />
          Account
        </Link>
        <h1 className="text-2xl font-bold text-foreground">{user.passwordHash ? "Change password" : "Set a password"}</h1>
        {!user.passwordHash && (
          <p className="mt-1 text-sm text-neutral-600">
            Your account uses passwordless sign-in. You can optionally set a password to use it as another way to log in.
          </p>
        )}
      </div>
      <div className="mt-6 flex w-full justify-center">
        <ChangePasswordForm hasPassword={Boolean(user.passwordHash)} />
      </div>
    </div>
  );
}
