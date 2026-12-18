"use client";

import { useUnreadMessages } from "@/components/UnreadMessages";
import { useEffect, useRef, useState, FormEvent } from "react";
import { MAX_MESSAGE_LENGTH, type ThreadMessage } from "@/lib/message-rules";

/** The conversation between the poster and the buyer of a booked ad. */
export function MessagesSection({
  adId,
  buyerId,
  otherName,
  initialMessages,
  initialCanSend,
}: {
  adId: string;
  buyerId?: string;
  otherName: string;
  initialMessages: ThreadMessage[];
  initialCanSend: boolean;
}) {
  const { refresh: refreshUnread } = useUnreadMessages();
  const sectionRef = useRef<HTMLElement>(null);
  const marked = useRef(new Set<string>());
  const endpoint = `/api/ads/${adId}/messages${buyerId ? `?buyer=${encodeURIComponent(buyerId)}` : ""}`;
  const [messages, setMessages] = useState(initialMessages);
  const [canSend, setCanSend] = useState(initialCanSend);
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const listRef = useRef<HTMLUListElement>(null);

  // Pick up new messages from the other person while this page is open.
  useEffect(() => {
    const timer = window.setInterval(async () => {
      const res = await fetch(endpoint).catch(() => null);
      if (!res?.ok) return;
      const data = await res.json();
      setMessages(data.messages);
      setCanSend(data.canSend);
    }, 8000);
    return () => window.clearInterval(timer);
  }, [endpoint]);

  useEffect(() => {
    const markVisible = async () => {
      const rect = sectionRef.current?.getBoundingClientRect();
      if (document.visibilityState !== "visible" || !rect || rect.top >= window.innerHeight || rect.bottom <= 0) return;
      const ids = messages.filter(message => !message.mine && !marked.current.has(message.id)).map(message => message.id);
      for (let i = 0; i < ids.length; i += 500) {
        const batch = ids.slice(i, i + 500);
        batch.forEach(id => marked.current.add(id));
        const response = await fetch("/api/messages/read", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ adId, buyerId, ids: batch }) }).catch(() => null);
        if (!response?.ok) batch.forEach(id => marked.current.delete(id));
      }
      if (ids.length) await refreshUnread();
    };
    void markVisible();
    document.addEventListener("visibilitychange", markVisible);
    const observer = new IntersectionObserver(() => { void markVisible(); });
    if (sectionRef.current) observer.observe(sectionRef.current);
    return () => { document.removeEventListener("visibilitychange", markVisible); observer.disconnect(); };
  }, [adId, buyerId, messages, refreshUnread]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages.length]);

  async function send(e: FormEvent) {
    e.preventDefault();
    if (!body.trim()) {
      setError("Write a message first");
      return;
    }
    setError(null);
    setSending(true);
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Something went wrong");
        return;
      }
      setMessages(data.messages);
      setBody("");
    } finally {
      setSending(false);
    }
  }

  return (
    <section ref={sectionRef} aria-labelledby="messages-heading" data-testid="messages" className="mt-6">
      <h2 id="messages-heading" className="text-base font-bold text-neutral-900">
        Messages with {otherName}
      </h2>

      {messages.length === 0 ? (
        <p className="mt-2 text-sm text-neutral-500">
          {canSend ? `No messages yet. Say hello to ${otherName}.` : "No messages were sent."}
        </p>
      ) : (
        <ul ref={listRef} className="mt-3 max-h-80 space-y-2 overflow-y-auto" aria-live="polite">
          {messages.map((m) => (
            <li key={m.id} className={`flex ${m.mine ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[85%] rounded-[var(--radius-card)] px-3 py-2 text-sm ${
                  m.mine ? "bg-brand-navy text-white" : "bg-brand-tint text-foreground"
                }`}
              >
                <p className="whitespace-pre-line break-words">{m.body}</p>
                <p className={`mt-1 text-[11px] ${m.mine ? "text-white" : "text-neutral-600"}`}>
                  {m.mine ? "You" : m.senderName} · {m.sentAt}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}

      {canSend ? (
        <form data-observe="MessagesSection" data-observe-target="MessagesSection.send.1" onSubmit={send} className="mt-3 space-y-2" noValidate>
          <label className="block">
            <span className="sr-only">Your message to {otherName}</span>
            <textarea data-observe="MessagesSection" data-observe-target="MessagesSection.change.2"
              value={body}
              onChange={(e) => setBody(e.target.value)}
              maxLength={MAX_MESSAGE_LENGTH}
              rows={2}
              placeholder={`Message ${otherName}`}
              className="w-full rounded-[var(--radius-btn)] border border-brand-border bg-white px-4 py-3 text-base outline-none focus:border-brand-navy focus:ring-4 focus:ring-brand-tint"
            />
          </label>
          {error && (
            <p role="alert" className="text-sm text-red-600">
              {error}
            </p>
          )}
          <button data-observe="MessagesSection" data-observe-target="MessagesSection.click.3"
            type="submit"
            disabled={sending}
            className="w-full rounded-[var(--radius-btn)] bg-brand-pink py-3 text-center text-base font-bold text-on-cta disabled:opacity-50"
          >
            {sending ? "Sending..." : "Send message"}
          </button>
        </form>
      ) : (
        <p className="mt-3 text-sm text-neutral-500">Messaging is unavailable.</p>
      )}
    </section>
  );
}
