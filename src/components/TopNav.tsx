"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { PlusCircleIcon } from "@heroicons/react/24/outline";
import { TagMark } from "@/components/TagMark";

const LINKS = [
  { href: "/", label: "Home" },
  { href: "/ads", label: "Ads" },
  { href: "/my-ads", label: "My ads" },
  { href: "/account", label: "Account" },
];

/** The desktop version's navigation: a bar across the top instead of the bottom tabs. */
export function TopNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Main"
      className="sticky top-0 z-30 flex h-16 items-center gap-4 border-b border-brand-border bg-white pl-6 pr-32 lg:gap-8 lg:pl-8 lg:pr-40"
    >
      <Link data-observe="TopNav" data-observe-target="TopNav.navigate.1" href="/" className="flex flex-none items-center gap-2 whitespace-nowrap">
        <TagMark className="h-7 w-7 text-brand-navy [--tag-hole:#ffffff]" />
        <span className="font-display text-xl font-extrabold tracking-tight text-brand-navy max-md:hidden">SwapCommunity</span>
      </Link>

      <div className="flex flex-1 items-center gap-4 lg:gap-6">
        {LINKS.map(({ href, label }) => {
          const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
          return (
            <Link data-observe="TopNav" data-observe-target="TopNav.navigate.2"
              key={href}
              href={href}
              className={`whitespace-nowrap border-b-2 py-5 text-sm ${
                active
                  ? "border-brand-navy font-bold text-brand-navy"
                  : "border-transparent font-medium text-neutral-600 hover:text-brand-navy"
              }`}
            >
              {label}
            </Link>
          );
        })}
      </div>

      <Link data-observe="TopNav" data-observe-target="TopNav.navigate.3"
        href="/post"
        className="flex flex-none items-center gap-2 whitespace-nowrap rounded-[var(--radius-btn)] bg-brand-pink px-4 py-2 text-sm font-bold text-on-cta"
      >
        <PlusCircleIcon className="h-5 w-5" />
        Post an item
      </Link>
    </nav>
  );
}
