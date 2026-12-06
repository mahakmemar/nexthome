"use client";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { observePage } from "@/lib/browser-observability";

export function ExperienceObserver() {
  const path = usePathname();
  const query = useSearchParams().toString();
  useEffect(() => { observePage(path); }, [path, query]);
  return null;
}
