"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";

const UnreadContext = createContext({ count: 0, refresh: async () => {} });
export function UnreadMessagesProvider({ userId, children }: { userId: string | null; children: ReactNode }) {
  const pending = useRef(0);
  const [count, setCount] = useState(0);
  const pathname = usePathname();
  const refresh = useCallback(async () => {
    if (!userId) return;
    const sequence = ++pending.current;
    const response = await fetch("/api/messages/unread", { cache: "no-store" }).catch(() => null);
    if (sequence !== pending.current) return;
    if (response?.status === 401) { setCount(0); return; }
    if (!response?.ok) return;
    const data = await response.json().catch(() => null);
    if (Number.isSafeInteger(data?.count) && data.count >= 0) setCount(data.count);
  }, [userId]);
  useEffect(() => {
    if (!userId) return;
    const update = () => { if (document.visibilityState === "visible") void refresh(); };
    update();
    const timer = window.setInterval(update, 15000);
    window.addEventListener("focus", update);
    document.addEventListener("visibilitychange", update);
    return () => { clearInterval(timer); window.removeEventListener("focus", update); document.removeEventListener("visibilitychange", update); };
  }, [refresh, userId, pathname]);
  return <UnreadContext.Provider value={{ count: userId ? count : 0, refresh }}>{children}</UnreadContext.Provider>;
}
export const useUnreadMessages = () => useContext(UnreadContext);
export function UnreadMessageBadge({ className = "" }: { className?: string }) {
  const { count } = useUnreadMessages();
  if (!count) return null;
  return <span data-testid="unread-message-badge" role="status" aria-label={`${count} unread ${count === 1 ? "message" : "messages"}`} className={`inline-flex min-h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold leading-5 text-white ${className}`}><span aria-hidden="true">{count > 99 ? "99+" : count}</span></span>;
}
