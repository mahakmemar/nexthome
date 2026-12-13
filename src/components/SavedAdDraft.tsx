"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { SAVED_POST_DRAFT_KEY } from "@/lib/wizard";

export function SavedAdDraft() {
  const [title, setTitle] = useState<string | null>(null);
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SAVED_POST_DRAFT_KEY);
      if (!saved) return;
      const draft = JSON.parse(saved);
      if (!draft?.data) return;
      // Browser storage is only available after the page mounts.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setTitle(typeof draft.data.title === "string" && draft.data.title.trim() ? draft.data.title : "Untitled ad");
    } catch {
      // Unavailable storage does not prevent viewing published ads.
    }
  }, []);

  if (title === null) return null;
  return (
    <section aria-labelledby="saved-draft-heading" className="mb-8 rounded-[var(--radius-card)] border border-brand-border bg-white p-4">
      <h2 id="saved-draft-heading" className="text-lg font-bold text-foreground">Saved for later</h2>
      <p className="mt-2 font-semibold text-neutral-900">{title}</p>
      <p className="mt-1 text-sm text-neutral-600">Saved on this browser. Your ad has not been published.</p>
      <Link data-observe="SavedAdDraft" data-observe-target="SavedAdDraft.resume.1" href="/post"
        className="mt-3 inline-block rounded-[var(--radius-btn)] bg-brand-navy px-4 py-2 text-sm font-semibold text-white">
        Resume draft
      </Link>
    </section>
  );
}
