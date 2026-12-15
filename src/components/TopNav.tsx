"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { PlusCircleIcon, RectangleStackIcon } from "@heroicons/react/24/outline";
import { TagMark } from "@/components/TagMark";

const LINKS = [
  { href: "/", label: "Home" },
  { href: "/ads", label: "Ads" },
  { href: "/my-ads", label: "My ads" },
  { href: "/account", label: "Account" },
];

/** Wide browser windows use a top navigation bar. */
export function TopNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Main"
      className="sticky top-0 z-30 hidden h-16 items-center gap-3 border-b border-brand-border bg-white pl-4 pr-28 lg:gap-5 lg:pl-6 lg:pr-32 desktop:flex"
    >
      <Link data-observe="TopNav" data-observe-target="TopNav.navigate.1" href="/" aria-label="SwapCommunity" className="flex flex-none items-center gap-2 whitespace-nowrap">
        <TagMark className="h-7 w-7 text-brand-navy [--tag-hole:#ffffff]" />
        <span className="font-display text-xl font-extrabold tracking-tight text-brand-navy hidden lg:inline">SwapCommunity</span>
      </Link>

      <div className="flex flex-1 items-center gap-3 lg:gap-5">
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

      <div className="flex flex-none items-center gap-2">
        <Link data-observe="TopNav" data-observe-target="TopNav.navigate.3"
          href="/post" aria-current={pathname === "/post" ? "page" : undefined}
          className="flex items-center gap-1.5 whitespace-nowrap rounded-[var(--radius-btn)] bg-brand-pink px-3 py-2 text-sm font-bold text-on-cta">
          <PlusCircleIcon className="h-5 w-5" />
          Post an item
        </Link>
        <Link data-observe="TopNav" data-observe-target="TopNav.several.4"
          href="/post/several" aria-current={pathname.startsWith("/post/several") ? "page" : undefined}
          className="flex items-center gap-1.5 whitespace-nowrap rounded-[var(--radius-btn)] border border-brand-navy bg-brand-tint px-3 py-2 text-sm font-bold text-brand-navy">
          <RectangleStackIcon className="h-5 w-5" />
          Post several items
        </Link>
      </div>
    </nav>
  );
}
