"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { ChevronRightIcon, UsersIcon } from "@heroicons/react/24/outline";
import { trackFacebookShare } from "@/lib/facebook-share-tracking";
import { FacebookShareLink } from "./FacebookShareLink";
import { facebookCommunityOptions, facebookGroupInput, type FacebookCommunityOption, type SavedFacebookGroup } from "@/lib/facebook-groups";
import { facebookGroupPost, type FacebookListing } from "@/lib/facebook-post";

const suggestedCommunityCount = facebookCommunityOptions([]).length;

async function groupsRequest(method = "GET", body?: unknown) {
  const response = await fetch("/api/facebook-groups", {
    method, credentials: "same-origin", cache: "no-store",
    ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error || "Couldn't update your saved groups. Please try again.");
  return data;
}

export function FacebookShare({ prominent = false, ...listing }: FacebookListing & { prominent?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const postInput = useRef<HTMLTextAreaElement>(null);
  const version = useRef(0);
  const id = useId();
  const [copyState, setCopyState] = useState<"idle" | "copied" | "manual">("idle");
  const [groups, setGroups] = useState<SavedFacebookGroup[]>([]);
  const [pendingSelection, setPendingSelection] = useState<{ url: string; isSelected: boolean } | null>(null);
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
  const options = facebookCommunityOptions(groups).map(group => pendingSelection?.url === group.url ? { ...group, isSelected: pendingSelection.isSelected } : group);
  const selected = options.filter(group => group.isSelected);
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
      if (revealEmpty && !facebookCommunityOptions(data.groups).length) setShowForm(true);
    } catch (error) {
      if (isCurrent(request)) setGroupsError(error instanceof Error ? error.message : "Couldn't load your groups. Please try again.");
    } finally { if (isCurrent(request)) setLoading(false); }
  }

  function open() {
    trackFacebookShare(listing.adUrl);
    setCopyState("idle");
    setGroups([]);
    setPendingSelection(null);
    setFormError("");
    setNotice("");
    setBusy(null);
    setName("");
    setUrl("");
    setShowForm(false);
    dialog.current?.showModal();
    if (dialog.current) dialog.current.scrollTop = 0;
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

  async function removeGroup(group: Pick<SavedFacebookGroup, "id">) {
    if (busy || !loaded) return;
    const request = version.current;
    setBusy(group.id);
    setGroupsError("");
    setNotice("");
    try {
      await groupsRequest("DELETE", { id: group.id });
      if (!isCurrent(request)) return;
      setGroups(previous => previous.filter(saved => saved.id !== group.id));
      setNotice(options.some(option => option.id === group.id && option.suggested) ? "Group removed from your saved choices." : "Group removed.");
    } catch (error) {
      if (isCurrent(request)) setGroupsError(error instanceof Error ? error.message : "Couldn't remove the group. Please try again.");
    } finally {
      if (isCurrent(request)) setBusy(null);
      else if (dialog.current?.open) void loadGroups();
    }
  }

  async function selectCommunity(group: FacebookCommunityOption, isSelected: boolean) {
    if (busy || !loaded) return;
    const request = version.current;
    setBusy(group.url);
    setPendingSelection({ url: group.url, isSelected });
    setGroupsError("");
    setNotice("");
    try {
      const data = group.id
        ? await groupsRequest("PATCH", { id: group.id, isSelected })
        : await groupsRequest("POST", { name: group.name, url: group.url, isSelected });
      if (!isCurrent(request)) return;
      setGroups(previous => previous.some(saved => saved.url === data.group.url)
        ? previous.map(saved => saved.url === data.group.url ? data.group : saved)
        : [...previous, data.group]);
      setNotice("Community selection saved.");
    } catch (error) {
      if (isCurrent(request)) setGroupsError(error instanceof Error ? error.message : "Couldn't save your selection. Please try again.");
    } finally {
      if (isCurrent(request)) { setBusy(null); setPendingSelection(null); }
      else if (dialog.current?.open) void loadGroups();
    }
  }

  if (listing.status !== "ACTIVE") return null;

  return <div className={prominent ? "mt-6" : "mt-2"}>
    {prominent ? <section data-testid="facebook-community-card" aria-labelledby={`${id}-card-title`}
      className="rounded-[var(--radius-card)] border border-brand-navy/25 bg-brand-tint/50 p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-btn)] bg-brand-tint text-brand-navy"><UsersIcon className="h-5 w-5" aria-hidden="true" /></span>
        <div className="min-w-0">
          <h2 id={`${id}-card-title`} className="text-xl font-extrabold leading-tight text-brand-navy">Find your item’s next neighbour.</h2>
          <p className="mt-2 text-sm leading-relaxed text-brand-navy/80">Share to your local Facebook communities. Your post is already prepared.</p>
        </div>
      </div>
      <button data-observe="FacebookShare" data-observe-target="FacebookShare.open.1" type="button" onClick={open}
        aria-haspopup="dialog" aria-controls={`${id}-dialog`}
        className="mt-4 flex min-h-14 w-full items-center justify-center gap-2 rounded-[var(--radius-btn)] bg-brand-pink px-3 py-4 text-sm font-bold text-on-cta sm:text-base">
        <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" aria-hidden="true"><path fill="currentColor" d="M22 12a10 10 0 1 0-11.56 9.88v-6.99H7.9V12h2.54V9.8c0-2.5 1.49-3.89 3.77-3.89 1.1 0 2.24.2 2.24.2v2.46h-1.26c-1.24 0-1.63.77-1.63 1.56V12h2.77l-.44 2.89h-2.33v6.99A10 10 0 0 0 22 12Z" /></svg>
        <span className="min-w-0 flex-1 text-center">Share to Facebook communities</span><ChevronRightIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
      </button>
      {suggestedCommunityCount > 0 && <p className="mt-3 flex items-center justify-center gap-2 text-center text-xs text-brand-navy/80"><span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-brand-navy" />{suggestedCommunityCount} suggested communities</p>}
      <div className="mt-1"><FacebookShareLink adUrl={listing.adUrl} post={post} textLink /></div>
    </section> : <>
      <FacebookShareLink adUrl={listing.adUrl} post={post} />
      <button data-observe="FacebookShare" data-observe-target="FacebookShare.open.1"
        type="button" onClick={open} aria-haspopup="dialog" aria-controls={`${id}-dialog`}
        className="min-h-11 w-full py-2 text-sm font-semibold text-brand-blue underline underline-offset-4">Choose Facebook communities</button>
    </>}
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
        <FacebookShareLink adUrl={listing.adUrl} post={post} secondary />
      </div>
      {copyState === "copied" && <p role="status" className="mt-2 text-sm text-brand-green">Post copied.</p>}
      {copyState === "manual" && <p role="status" className="mt-2 text-sm text-neutral-600">Clipboard isn&apos;t available. Select the post above and copy it manually.</p>}
      <section aria-labelledby={`${id}-groups`} aria-busy={loading || !!busy} className="mt-6 border-t border-brand-border pt-5">
        <div className="flex items-center justify-between gap-3">
          <h3 id={`${id}-groups`} className="font-bold text-brand-navy">Choose communities</h3>
          <button data-observe="FacebookShare" data-observe-target="FacebookShare.groupForm.6" type="button"
            disabled={loading || !!busy || !loaded} aria-expanded={showForm} aria-controls={`${id}-group-form`}
            onClick={() => { setShowForm(value => !value); setFormError(""); }}
            className="min-h-11 shrink-0 px-2 text-sm font-semibold text-brand-blue underline underline-offset-4 disabled:opacity-50">{showForm ? "Hide form" : "Add group"}</button>
        </div>
        <p className="mt-1 text-xs text-neutral-500">Your checked choices are private and remembered for future listings.</p>
        {loading && <p role="status" className="mt-3 text-sm text-neutral-600">Loading saved groups…</p>}
        {!loading && loaded && !groups.length && <p className="mt-3 text-sm text-neutral-500">No saved groups yet.</p>}
        {!!options.length && <ul className="mt-3 space-y-3" aria-label="Facebook communities">
          {options.map(group => <li key={group.url} className={`rounded-[var(--radius-btn)] border p-3 ${group.isSelected ? "border-brand-blue bg-brand-tint" : "border-brand-border"}`}>
            <label className="flex min-h-11 cursor-pointer items-center gap-3">
              <input data-observe="FacebookShare" data-observe-target="FacebookShare.community.14" type="checkbox" checked={group.isSelected}
                disabled={loading || !!busy || !loaded} aria-label={`Share to ${group.name} by default`}
                onChange={event => void selectCommunity(group, event.target.checked)} className="h-5 w-5 shrink-0 accent-brand-blue disabled:opacity-50" />
              <span className="min-w-0 break-words text-sm font-semibold text-brand-navy">{group.name}{group.suggested && <span className="mt-1 block text-xs font-normal text-neutral-500">Vancouver suggestion</span>}</span>
            </label>
            <div className="mt-1 flex flex-wrap items-center gap-x-4">
              <a data-observe="FacebookShare" data-observe-target="FacebookShare.openGroup.7" href={group.url} target="_blank" rel="noopener noreferrer"
                aria-label={`Open Group: ${group.name} (opens in a new tab)`} className="inline-flex min-h-10 items-center rounded-[var(--radius-btn)] border border-brand-border px-3 text-sm font-semibold text-brand-blue hover:bg-brand-tint">Open Group</a>
              {group.id && <button data-observe="FacebookShare" data-observe-target="FacebookShare.removeGroup.8" type="button" disabled={!!busy || loading}
                onClick={() => { if (group.id) void removeGroup({ id: group.id }); }} aria-label={`Remove ${group.name}`}
                className="min-h-10 text-sm text-neutral-600 underline underline-offset-4 disabled:opacity-50">{busy === group.id ? "Removing…" : "Remove"}</button>}
            </div>
          </li>)}
        </ul>}
        {groupsError && <div role="alert" className="mt-3 text-sm text-red-700"><p>{groupsError}</p>
          <button data-observe="FacebookShare" data-observe-target="FacebookShare.retryGroups.9" type="button" disabled={!!busy}
            onClick={() => void loadGroups(true)} className="mt-1 min-h-10 font-semibold underline">Try again</button>
        </div>}
        {notice && <p role="status" className="mt-3 text-sm text-brand-green">{notice}</p>}
        {selected.length > 0 && <section aria-label="Share to selected communities" className="mt-4 rounded-[var(--radius-btn)] border border-brand-border p-3">
          <h4 className="text-sm font-bold text-brand-navy">Share to selected communities ({selected.length})</h4>
          <p className="mt-1 text-xs leading-relaxed text-neutral-600">Open each group, paste your copied post and publish on Facebook. Your post is copied when you open a group.</p>
          <div className="mt-3 grid gap-2">{selected.map(group => <a key={group.url} href={group.url} target="_blank" rel="noopener noreferrer"
            data-observe="FacebookShare" data-observe-target="FacebookShare.shareGroup.15" onClick={() => void copyPost()}
            aria-label={`Share to ${group.name} (opens in a new tab)`}
            className="min-h-11 break-words rounded-[var(--radius-btn)] border border-brand-blue px-3 py-3 text-center text-sm font-semibold text-brand-blue">Open {group.name}</a>)}</div>
        </section>}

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
