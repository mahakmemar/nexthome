"use client";

import { useEffect, useState } from "react";
import { keyboardInset } from "@/lib/keyboard-inset";

/**
 * The big button pinned to the bottom of the screen (Continue, Publish, Pick up).
 * It normally sits just above the bottom tabs. When the phone's keyboard opens it moves up to sit
 * right above the keyboard, so the keyboard never covers it, and drops back when the keyboard closes.
 * On desktop it is part of the page and doesn't float.
 */
export function FixedBottomBar({ children }: { children: React.ReactNode }) {
  const [inset, setInset] = useState(0);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const update = () => setInset(keyboardInset(window.innerHeight, viewport.height, viewport.offsetTop));
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
    };
  }, []);

  return (
    <div
      data-testid="fixed-bar"
      style={inset > 0 ? { bottom: inset } : undefined}
      className="fixed inset-x-0 bottom-[calc(73px+env(safe-area-inset-bottom))] z-20 mx-auto max-w-[1200px] app:max-w-[480px] bg-white/0 px-4 pb-3 desktop:static desktop:mt-6 desktop:w-full desktop:max-w-none desktop:px-0 desktop:pb-0"
    >
      {children}
    </div>
  );
}
