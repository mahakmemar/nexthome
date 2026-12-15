"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  HomeIcon,
  Squares2X2Icon,
  PlusCircleIcon,
  RectangleStackIcon,
  ChatBubbleLeftRightIcon,
  UserCircleIcon,
} from "@heroicons/react/24/outline";
import {
  HomeIcon as HomeIconSolid,
  Squares2X2Icon as Squares2X2IconSolid,
  UserCircleIcon as UserCircleIconSolid,
} from "@heroicons/react/24/solid";

const NAV_ITEMS = [
  { href: "/", label: "Home", Icon: HomeIcon, ActiveIcon: HomeIconSolid },
  { href: "/ads", label: "Ads", Icon: Squares2X2Icon, ActiveIcon: Squares2X2IconSolid },
  { href: "/post", label: "Post an item", Icon: PlusCircleIcon, ActiveIcon: PlusCircleIcon, isCta: true },
  { href: "/post/several", label: "Post several items", shortLabel: "Post several", Icon: RectangleStackIcon, ActiveIcon: RectangleStackIcon, isCta: true, secondary: true },
  { href: "/my-ads", label: "My ads", Icon: ChatBubbleLeftRightIcon, ActiveIcon: ChatBubbleLeftRightIcon },
  { href: "/account", label: "Account", Icon: UserCircleIcon, ActiveIcon: UserCircleIconSolid },
];

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="Main" className="sticky bottom-0 z-30 flex items-stretch border-t border-brand-border bg-white pb-[env(safe-area-inset-bottom)] desktop:hidden">
      {NAV_ITEMS.map(({ href, label, shortLabel, Icon, ActiveIcon, isCta, secondary }) => {
        const active = href === "/" || href === "/post" ? pathname === href : pathname.startsWith(href);
        const ItemIcon = active ? ActiveIcon : Icon;

        if (isCta) {
          return (
            <Link data-observe="BottomNav" data-observe-target="BottomNav.navigate.1"
              key={href}
              href={href}
              aria-label={label}
              aria-current={active ? "page" : undefined}
              className="flex min-w-0 flex-[1.15] flex-col items-center justify-center gap-1 py-2 text-xs font-semibold text-foreground"
            >
              <span className={`flex h-9 w-9 items-center justify-center rounded-full ${secondary ? "border border-brand-navy bg-brand-tint text-brand-navy" : "bg-brand-pink text-on-cta"}`}>
                <ItemIcon className="h-5 w-5" />
              </span>
              <span className="whitespace-nowrap text-[10px] leading-4 tracking-tight">{shortLabel || label}</span>
            </Link>
          );
        }

        return (
          <Link data-observe="BottomNav" data-observe-target="BottomNav.navigate.2"
            key={href}
            href={href}
            className={`flex flex-1 flex-col items-center justify-center gap-1 py-2 text-xs ${
              active ? "font-bold text-brand-navy" : "font-medium text-neutral-500"
            }`}
          >
            <ItemIcon className="h-6 w-6" />
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
