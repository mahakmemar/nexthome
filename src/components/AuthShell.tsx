import { TagMark } from "@/components/TagMark";

/**
 * The frame around log in and sign up: a spruce band with the name and the promise, and the form
 * on a white sheet that overlaps it. Everything is left-aligned.
 */
export function AuthShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-[calc(100vh-3.5rem)] bg-brand-navy desktop:grid desktop:min-h-[calc(100vh-4rem)] desktop:grid-cols-2">
      <div className="px-6 pb-12 pt-10 pr-24 text-white min-[430px]:pr-6 desktop:flex desktop:flex-col desktop:justify-center desktop:px-16 desktop:pb-10">
        <div className="flex items-center gap-2">
          <TagMark className="h-7 w-7 text-brand-pink [--tag-hole:var(--brand-navy)]" />
          <span className="font-display text-xl font-extrabold tracking-tight">SwapCommunity</span>
        </div>
        <p className="mt-6 max-w-[16rem] font-display text-3xl desktop:max-w-md desktop:text-5xl font-bold leading-[1.1]">
          Free things from your neighbours.
        </p>
      </div>

      <div className="rounded-t-[1.75rem] bg-white px-6 pb-12 pt-8 desktop:flex desktop:flex-col desktop:justify-center desktop:rounded-none desktop:px-16 desktop:[&>*]:w-full desktop:[&>*]:max-w-md">
        <h1 className="text-2xl font-bold text-foreground">{title}</h1>
        <p className="mb-7 mt-1 text-sm text-neutral-600">{subtitle}</p>
        {children}
      </div>
    </div>
  );
}
