"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { facebookGroupInput, type SavedFacebookGroup } from "@/lib/facebook-groups";
import { facebookGroupPost, type FacebookListing } from "@/lib/facebook-post";

async function groupsRequest(method = "GET", body?: unknown) {
  const response = await fetch("/api/facebook-groups", {
    method, credentials: "same-origin", cache: "no-store",
    ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error || "Couldn't update your saved groups. Please try again.");
  return data;
}

export function FacebookShare(listing: FacebookListing) {
  const dialog = useRef<HTMLDialogElement>(null);
  const postInput = useRef<HTMLTextAreaElement>(null);
  const version = useRef(0);
  const id = useId();
  const [copyState, setCopyState] = useState<"idle" | "copied" | "manual">("idle");
  const [groups, setGroups] = useState<SavedFacebookGroup[]>([]);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [groupsError, setGroupsError] = useState("");
  const [formError, setFormError] = useState("");
  const [notice, setNotice] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const post = facebookGroupPost(listing);
  const isCurrent = (request: number) => request === version.current && !!dialog.current?.open;

  async function loadGroups(revealEmpty = false) {
    const request = ++version.current;
    setLoading(true);
    setLoaded(false);
    setGroupsError("");
    try {
      const data = await groupsRequest();
      if (!isCurrent(request)) return;
      setGroups(data.groups);
      setLoaded(true);
      if (revealEmpty && !data.groups.length) setShowForm(true);
    } catch (error) {
      if (isCurrent(request)) setGroupsError(error instanceof Error ? error.message : "Couldn't load your groups. Please try again.");
    } finally { if (isCurrent(request)) setLoading(false); }
  }

  function open() {
    setCopyState("idle");
    setGroups([]);
    setFormError("");
    setNotice("");
    setBusy(null);
    setName("");
    setUrl("");
    setShowForm(false);
    dialog.current?.showModal();
    void loadGroups(true);
  }

  async function copyPost() {
    try {
      await navigator.clipboard.writeText(post);
      setCopyState("copied");
    } catch {
      setCopyState("manual");
      postInput.current?.focus();
      postInput.current?.select();
    }
  }

  async function addGroup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !loaded) return;
    setFormError("");
    setNotice("");
    const parsed = facebookGroupInput.safeParse({ name, url });
    if (!parsed.success) { setFormError(parsed.error.issues[0].message); return; }
    const request = version.current;
    setBusy("add");
    try {
      const data = await groupsRequest("POST", parsed.data);
      if (!isCurrent(request)) return;
      setGroups(previous => [...previous, data.group]);
      setName("");
      setUrl("");
      setShowForm(false);
      setNotice("Group saved.");
    } catch (error) {
      if (isCurrent(request)) setFormError(error instanceof Error ? error.message : "Couldn't save the group. Please try again.");
    } finally {
      if (isCurrent(request)) setBusy(null);
      else if (dialog.current?.open) void loadGroups();
    }
  }

  async function removeGroup(group: SavedFacebookGroup) {
    if (busy || !loaded) return;
    const request = version.current;
    setBusy(group.id);
    setGroupsError("");
    setNotice("");
    try {
      await groupsRequest("DELETE", { id: group.id });
      if (!isCurrent(request)) return;
      setGroups(previous => previous.filter(saved => saved.id !== group.id));
      setNotice("Group removed.");
    } catch (error) {
      if (isCurrent(request)) setGroupsError(error instanceof Error ? error.message : "Couldn't remove the group. Please try again.");
    } finally {
      if (isCurrent(request)) setBusy(null);
      else if (dialog.current?.open) void loadGroups();
    }
  }

  return <div className="mt-2">
    <button data-observe="FacebookShare" data-observe-target="FacebookShare.open.1"
      type="button" onClick={open} aria-haspopup="dialog" aria-controls={`${id}-dialog`}
      className="w-full rounded-[var(--radius-btn)] bg-brand-pink px-3 py-3 text-sm font-bold text-on-cta">Share</button>
    <dialog ref={dialog} id={`${id}-dialog`} aria-labelledby={`${id}-heading`} onClose={() => { version.current++; }}
      className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-xl overflow-y-auto rounded-[var(--radius-card)] border border-brand-border bg-white p-4 text-foreground shadow-xl backdrop:bg-black/50 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <h2 id={`${id}-heading`} className="pt-1 text-xl font-bold text-brand-navy">Share to Facebook Groups</h2>
        <button data-observe="FacebookShare" data-observe-target="FacebookShare.close.5" type="button" aria-label="Close"
          onClick={() => dialog.current?.close()} className="min-h-10 min-w-10 shrink-0 rounded-[var(--radius-btn)] text-xl">×</button>
      </div>
      <p className="mt-2 text-sm leading-relaxed text-neutral-600">Choose a Facebook Group, paste your post, and publish it.</p>
      <label htmlFor={`${id}-post`} className="mb-2 mt-5 block text-sm font-semibold">Your Facebook post</label>
      <textarea ref={postInput} data-observe="FacebookShare" data-observe-target="FacebookShare.select.3"
        id={`${id}-post`} readOnly rows={8} value={post} onClick={event => event.currentTarget.select()}
        className="w-full rounded-[var(--radius-btn)] border border-brand-border px-3 py-3 text-sm leading-relaxed" />
      <div className="mt-3 grid grid-cols-2 gap-3">
        <button data-observe="FacebookShare" data-observe-target="FacebookShare.copy.2" type="button" onClick={() => void copyPost()}
          className="min-h-12 rounded-[var(--radius-btn)] bg-brand-pink px-3 py-3 text-sm font-bold text-on-cta">Copy post</button>
        <a data-observe="FacebookShare" data-observe-target="FacebookShare.facebook.4" href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(listing.adUrl)}`} target="_blank" rel="noopener noreferrer"
          className="flex min-h-12 items-center justify-center rounded-[var(--radius-btn)] border border-brand-blue px-3 py-3 text-center text-sm font-semibold text-brand-blue">Open Facebook post<span className="sr-only"> (opens in a new tab)</span></a>
      </div>
      {copyState === "copied" && <p role="status" className="mt-2 text-sm text-brand-green">Post copied.</p>}
      {copyState === "manual" && <p role="status" className="mt-2 text-sm text-neutral-600">Clipboard isn&apos;t available. Select the post above and copy it manually.</p>}
      <section aria-labelledby={`${id}-groups`} aria-busy={loading || !!busy} className="mt-6 border-t border-brand-border pt-5">
        <div className="flex items-center justify-between gap-3">
          <h3 id={`${id}-groups`} className="font-bold text-brand-navy">Saved Facebook Groups</h3>
          <button data-observe="FacebookShare" data-observe-target="FacebookShare.groupForm.6" type="button"
            disabled={loading || !!busy || !loaded} aria-expanded={showForm} aria-controls={`${id}-group-form`}
            onClick={() => { setShowForm(value => !value); setFormError(""); }}
            className="min-h-11 shrink-0 px-2 text-sm font-semibold text-brand-blue underline underline-offset-4 disabled:opacity-50">{showForm ? "Hide form" : "Add group"}</button>
        </div>
        <p className="mt-1 text-xs text-neutral-500">Private to your account and available on your other listings.</p>
        {loading && <p role="status" className="mt-3 text-sm text-neutral-600">Loading saved groups…</p>}
        {!loading && loaded && !groups.length && <p className="mt-3 text-sm text-neutral-500">No saved groups yet.</p>}
        {!!groups.length && <ul className="mt-3 max-h-56 space-y-3 overflow-y-auto" aria-label="Your saved Facebook Groups">
          {groups.map(group => <li key={group.id} className="rounded-[var(--radius-btn)] border border-brand-border p-3">
            <p className="break-words text-sm font-semibold text-brand-navy">{group.name}</p>
            <div className="mt-1 flex flex-wrap items-center gap-x-4">
              <a data-observe="FacebookShare" data-observe-target="FacebookShare.openGroup.7" href={group.url} target="_blank" rel="noopener noreferrer"
                aria-label={`Open Group: ${group.name} (opens in a new tab)`} className="inline-flex min-h-10 items-center rounded-[var(--radius-btn)] border border-brand-border px-3 text-sm font-semibold text-brand-blue hover:bg-brand-tint">Open Group</a>
              <button data-observe="FacebookShare" data-observe-target="FacebookShare.removeGroup.8" type="button" disabled={!!busy || loading}
                onClick={() => void removeGroup(group)} aria-label={`Remove ${group.name}`}
                className="min-h-10 text-sm text-neutral-600 underline underline-offset-4 disabled:opacity-50">{busy === group.id ? "Removing…" : "Remove"}</button>
            </div>
          </li>)}
        </ul>}
        {groupsError && <div role="alert" className="mt-3 text-sm text-red-700"><p>{groupsError}</p>
          <button data-observe="FacebookShare" data-observe-target="FacebookShare.retryGroups.9" type="button" disabled={!!busy}
            onClick={() => void loadGroups(true)} className="mt-1 min-h-10 font-semibold underline">Try again</button>
        </div>}
        {notice && <p role="status" className="mt-3 text-sm text-brand-green">{notice}</p>}
        {showForm && <form id={`${id}-group-form`} data-observe="FacebookShare" data-observe-target="FacebookShare.addGroup.10"
          onSubmit={event => void addGroup(event)} className="mt-4 space-y-3">
          <div><label htmlFor={`${id}-name`} className="mb-1 block text-sm font-semibold">Group name</label>
            <input data-observe="FacebookShare" data-observe-target="FacebookShare.groupName.11" id={`${id}-name`} name="facebookGroupName" required maxLength={100} autoComplete="off"
              value={name} onChange={event => setName(event.target.value)} placeholder="e.g. Vancouver Buy Nothing"
              className="w-full rounded-[var(--radius-btn)] border border-brand-border px-3 py-3 text-sm" /></div>
          <div><label htmlFor={`${id}-url`} className="mb-1 block text-sm font-semibold">Facebook Group URL</label>
            <input data-observe="FacebookShare" data-observe-target="FacebookShare.groupUrl.12" id={`${id}-url`} name="facebookGroupUrl" inputMode="url" required maxLength={2048} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false}
              value={url} onChange={event => setUrl(event.target.value)} placeholder="https://www.facebook.com/groups/123456/"
              className="w-full rounded-[var(--radius-btn)] border border-brand-border px-3 py-3 text-sm" /></div>
          {formError && <p role="alert" className="text-sm text-red-700">{formError}</p>}
          <button data-observe="FacebookShare" data-observe-target="FacebookShare.saveGroup.13" type="submit" disabled={!!busy || loading || !loaded}
            className="min-h-11 w-full rounded-[var(--radius-btn)] border border-brand-blue px-4 py-3 text-sm font-semibold text-brand-blue disabled:opacity-50">{busy === "add" ? "Saving…" : "Save group"}</button>
        </form>}
      </section>
    </dialog>
  </div>;
}
