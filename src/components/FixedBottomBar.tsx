"use client";

import { useEffect, useState } from "react";
import { keyboardInset } from "@/lib/keyboard-inset";

/**
 * The big button pinned to the bottom of the screen (Continue, Publish, Pick up).
 * It normally sits just above the bottom tabs. While the phone's keyboard is open it follows
 * the form content, so it cannot cover a field or its help text.
 * On desktop it is part of the page and doesn't float.
 */
export function FixedBottomBar({ children }: { children: React.ReactNode }) {
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    // Panning to a field changes offsetTop, but the keyboard is still open.
    const update = () => setKeyboardOpen(keyboardInset(window.innerHeight, viewport.height, 0) > 0);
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
      className={`${keyboardOpen ? "static mt-6" : "fixed inset-x-0 bottom-[calc(73px+env(safe-area-inset-bottom))] px-4 pb-3 pt-3"} z-20 mx-auto max-w-[1200px] app:max-w-[480px] bg-white desktop:static desktop:mt-6 desktop:w-full desktop:max-w-none desktop:px-0 desktop:py-0`}
    >
      {children}
    </div>
  );
}
