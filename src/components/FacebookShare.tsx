"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type MouseEvent } from "react";
import { ArrowRightIcon, CheckIcon, ChevronRightIcon, DocumentDuplicateIcon, UsersIcon } from "@heroicons/react/24/outline";
import { trackFacebookShare } from "@/lib/facebook-share-tracking";
import { FacebookShareLink } from "./FacebookShareLink";
import { facebookCommunityOptions, facebookGroupInput, type FacebookCommunityOption, type SavedFacebookGroup } from "@/lib/facebook-groups";
import { facebookGroupPost, shortFacebookDescription, type FacebookListing } from "@/lib/facebook-post";
import { adPriceLabel } from "@/lib/money";

const suggestedCommunityCount = facebookCommunityOptions([]).length;
// Another listing's modal must wait for an outstanding preference save before reading.
let pendingGroupWrite: Promise<unknown> | null = null;

function beginGroupWrite(method: string, body: unknown) {
  if (pendingGroupWrite) return null;
  const operation = groupsRequest(method, body);
  pendingGroupWrite = operation;
  return operation;
}

function endGroupWrite(operation: Promise<unknown>) {
  if (pendingGroupWrite === operation) pendingGroupWrite = null;
}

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
  const modalBody = useRef<HTMLDivElement>(null);
  const postInput = useRef<HTMLTextAreaElement>(null);
  const communityHeading = useRef<HTMLHeadingElement>(null);
  const version = useRef(0);
  const loadVersion = useRef(0);
  const copyVersion = useRef(0);
  const id = useId();
  const [copyState, setCopyState] = useState<"idle" | "copying" | "copied" | "manual" | "manual-copied">("idle");
  const [copiedPost, setCopiedPost] = useState<string | null>(null);
  const [showPost, setShowPost] = useState(false);
  const [managing, setManaging] = useState(false);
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
  const [progress, setProgress] = useState<{ post: string; urls: string[] }>({ post: "", urls: [] });
  const [actionNotice, setActionNotice] = useState("");
  const post = facebookGroupPost(listing);
  const options = facebookCommunityOptions(groups).map(group => pendingSelection?.url === group.url ? { ...group, isSelected: pendingSelection.isSelected } : group);
  const selected = options.filter(group => group.isSelected);
  const copied = copiedPost === post && (copyState === "copied" || copyState === "manual-copied");
  const visited = progress.post === post ? progress.urls : [];
  const remaining = selected.filter(group => !visited.includes(group.url));
  const nextGroup = remaining[0] ?? selected[0] ?? null;
  const visitedCount = selected.length - remaining.length;
  const ctaLabel = visitedCount === 0 ? "Continue to Facebook"
    : remaining.length ? `Next community (${visitedCount + 1} of ${selected.length})`
    : selected.length === 1 ? "Open community again" : "Open first community again";
  const canContinue = copied && !!nextGroup && loaded && !loading && !busy;
  const readyLabel = !copied ? "Copy your post first" : loading ? "Loading communities…" : busy ? "Saving choices…" : !loaded ? "Load your communities to continue" : !selected.length ? "Choose a community" : "Post copied ✓";
  const isCurrent = (request: number) => request === version.current && !!dialog.current?.open;

  useEffect(() => {
    if (copyState === "manual" && showPost && dialog.current?.open) {
      postInput.current?.focus();
      postInput.current?.select();
    }
  }, [copyState, showPost]);

  function resetProgress() {
    setProgress({ post, urls: [] });
    setActionNotice("");
  }

  async function loadGroups(revealEmpty = false) {
    const session = version.current, request = ++loadVersion.current;
    const current = () => isCurrent(session) && request === loadVersion.current;
    setLoading(true); setLoaded(false); setGroupsError("");
    try {
      await pendingGroupWrite?.catch(() => {});
      if (!current()) return;
      const data = await groupsRequest();
      if (!current()) return;
      setGroups(data.groups); setLoaded(true); resetProgress();
      if (revealEmpty && !facebookCommunityOptions(data.groups).length) { setManaging(true); setShowForm(true); }
    } catch (error) {
      if (current()) setGroupsError(error instanceof Error ? error.message : "Couldn't load your groups. Please try again.");
    } finally { if (current()) setLoading(false); }
  }

  function open() {
    version.current++;
    trackFacebookShare(listing.adUrl);
    setCopyState("idle"); setCopiedPost(null); setShowPost(false); setManaging(false);
    setGroups([]); setPendingSelection(null); setFormError(""); setNotice("");
    setBusy(null); setName(""); setUrl(""); setShowForm(false); resetProgress();
    dialog.current?.showModal();
    if (modalBody.current) modalBody.current.scrollTop = 0;
    void loadGroups(true);
  }

  async function copyPost() {
    const session = version.current, request = ++copyVersion.current;
    setCopyState("copying");
    try {
      await navigator.clipboard.writeText(post);
      if (isCurrent(session) && request === copyVersion.current) { setCopiedPost(post); setCopyState("copied"); }
    } catch {
      if (isCurrent(session) && request === copyVersion.current) { setCopyState("manual"); setShowPost(true); }
    }
  }

  function confirmManualCopy() {
    setCopiedPost(post); setCopyState("manual-copied");
    communityHeading.current?.focus();
  }

  function startMutation(method: string, body: unknown, key: string) {
    if (!loaded || loading || pendingGroupWrite) return null;
    const operation = beginGroupWrite(method, body);
    if (operation) setBusy(key);
    return operation;
  }

  function finishMutation(operation: Promise<unknown>, session: number) {
    endGroupWrite(operation);
    if (isCurrent(session)) { setBusy(null); setPendingSelection(null); }
  }

  async function addGroup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setFormError(""); setNotice("");
    const parsed = facebookGroupInput.safeParse({ name, url });
    if (!parsed.success) { setFormError(parsed.error.issues[0].message); return; }
    const session = version.current, operation = startMutation("POST", parsed.data, "add");
    if (!operation) return;
    try {
      const data = await operation;
      if (!isCurrent(session)) return;
      setGroups(previous => [...previous, data.group]); setName(""); setUrl(""); setShowForm(false); setNotice("Group saved.");
    } catch (error) {
      if (isCurrent(session)) setFormError(error instanceof Error ? error.message : "Couldn't save the group. Please try again.");
    } finally { finishMutation(operation, session); }
  }

  async function removeGroup(group: Pick<SavedFacebookGroup, "id">) {
    const previous = options.find(option => option.id === group.id);
    const session = version.current, operation = startMutation("DELETE", { id: group.id }, group.id);
    if (!operation) return;
    setGroupsError(""); setNotice("");
    try {
      await operation;
      if (!isCurrent(session)) return;
      setGroups(saved => saved.filter(item => item.id !== group.id));
      if (previous?.isSelected) resetProgress();
      setNotice(previous?.suggested ? "Group removed from your saved choices." : "Group removed.");
    } catch (error) {
      if (isCurrent(session)) setGroupsError(error instanceof Error ? error.message : "Couldn't remove the group. Please try again.");
    } finally { finishMutation(operation, session); }
  }

  async function selectCommunity(group: FacebookCommunityOption, isSelected: boolean) {
    const session = version.current;
    const operation = group.id ? startMutation("PATCH", { id: group.id, isSelected }, group.url)
      : startMutation("POST", { name: group.name, url: group.url, isSelected }, group.url);
    if (!operation) return;
    setPendingSelection({ url: group.url, isSelected }); setGroupsError(""); setNotice("");
    try {
      const data = await operation;
      if (!isCurrent(session)) return;
      setGroups(previous => previous.some(saved => saved.url === data.group.url)
        ? previous.map(saved => saved.url === data.group.url ? data.group : saved) : [...previous, data.group]);
      resetProgress(); setNotice("Community selection saved.");
    } catch (error) {
      if (isCurrent(session)) setGroupsError(error instanceof Error ? error.message : "Couldn't save your selection. Please try again.");
    } finally { finishMutation(operation, session); }
  }

  function continueSharing(event: MouseEvent<HTMLAnchorElement>) {
    if (!canContinue || !nextGroup || pendingGroupWrite) { event.preventDefault(); return; }
    const session = version.current, group = nextGroup, restart = remaining.length === 0;
    // Advance after the native link opens, so React cannot replace its href before navigation.
    setTimeout(() => {
      if (!isCurrent(session)) return;
      setProgress(previous => ({ post, urls: restart ? [group.url] : [...new Set([...(previous.post === post ? previous.urls : []), group.url])] }));
      setActionNotice(`Paste your copied post into ${group.name} and publish it on Facebook. Return here for the next community.`);
    }, 0);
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
      className="m-auto max-h-[90dvh] w-[calc(100%-1.5rem)] max-w-xl overflow-hidden rounded-[var(--radius-card)] border border-brand-border bg-white p-0 text-foreground shadow-xl backdrop:bg-black/50 open:flex open:flex-col">
      <header className="flex shrink-0 items-start justify-between gap-3 border-b border-brand-border px-4 py-4 sm:px-5">
        <div className="min-w-0"><h2 id={`${id}-heading`} className="text-2xl font-bold leading-tight text-brand-navy">Share to Facebook<br />communities</h2>
          <p className="mt-2 text-xs leading-relaxed text-neutral-500">Copy your post. Choose your groups. Share it locally.</p></div>
        <button data-observe="FacebookShare" data-observe-target="FacebookShare.close.5" type="button" aria-label="Close"
          onClick={() => dialog.current?.close()} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-btn)] bg-background text-xl text-neutral-600">×</button>
      </header>
      <div ref={modalBody} data-testid="community-share-body" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5">
        <section aria-labelledby={`${id}-copy-heading`}>
          <div className="mb-3 flex items-center gap-2">
            <span aria-hidden="true" className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${copied ? "bg-brand-navy text-white" : "bg-brand-tint text-brand-navy"}`}>1</span>
            <h3 id={`${id}-copy-heading`} className="text-sm font-bold">Copy post</h3>
            {copied && <span className="text-xs font-semibold text-brand-green">Copied</span>}
          </div>
          <div className="overflow-hidden rounded-[var(--radius-btn)] border border-brand-border bg-background/50">
            <div className="px-3 py-3"><p className="break-words text-sm font-semibold">{listing.title} · {adPriceLabel(listing.price)}</p>
              <p className="mt-1 line-clamp-2 break-words text-xs leading-relaxed text-neutral-600">{shortFacebookDescription(listing.description)}</p>
              <p className="mt-1 text-xs text-neutral-500">Description, pickup note and listing link included.</p></div>
            {showPost && <div id={`${id}-full-post`} className="px-3 pb-3"><label htmlFor={`${id}-post`} className="sr-only">Your Facebook post</label>
              <textarea ref={postInput} data-observe="FacebookShare" data-observe-target="FacebookShare.select.3"
                id={`${id}-post`} readOnly rows={6} value={post} onClick={event => event.currentTarget.select()}
                className="w-full rounded-[var(--radius-btn)] border border-brand-border bg-white px-3 py-3 text-sm leading-relaxed" /></div>}
            <div className="flex items-center justify-between gap-3 border-t border-brand-border bg-white px-3 py-2">
              <button data-observe="FacebookShare" data-observe-target="FacebookShare.previewPost.16" type="button"
                aria-expanded={showPost} aria-controls={`${id}-full-post`} onClick={() => setShowPost(value => !value)}
                className="min-h-11 text-xs text-brand-blue underline underline-offset-4">{showPost ? "Hide full post" : "View full post"}</button>
              <button data-observe="FacebookShare" data-observe-target="FacebookShare.copy.2" type="button" disabled={copyState === "copying"}
                onClick={() => void copyPost()} className={`flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-btn)] border px-3 py-2 text-sm font-bold disabled:opacity-50 ${copied ? "border-brand-border bg-brand-tint/50 text-brand-green" : "border-brand-navy text-brand-navy"}`}>
                {copied ? <CheckIcon aria-hidden="true" className="h-4 w-4" /> : <DocumentDuplicateIcon aria-hidden="true" className="h-4 w-4" />}
                {copyState === "copying" ? "Copying…" : copied ? "Copied" : "Copy post"}
              </button>
            </div>
          </div>
          {copied && <p role="status" className="mt-2 text-xs text-brand-green">Post copied. Paste it into Facebook after you open a community.</p>}
          {copyState === "manual" && <div className="mt-2">
            <p role="status" className="text-xs leading-relaxed text-neutral-600">Clipboard isn&apos;t available. Select the full post and copy it manually, then confirm below.</p>
            <button data-observe="FacebookShare" data-observe-target="FacebookShare.manualCopy.17" type="button" onClick={confirmManualCopy}
              className="min-h-11 text-sm font-semibold text-brand-blue underline underline-offset-4">I&apos;ve copied the post</button>
          </div>}
        </section>
        <section aria-labelledby={`${id}-groups`} aria-busy={loading || !!busy} className="mt-6">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2"><span aria-hidden="true" className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-tint text-xs font-bold text-brand-navy">2</span>
              <h3 ref={communityHeading} tabIndex={-1} id={`${id}-groups`} className="text-sm font-bold">Select communities</h3></div>
            <button data-observe="FacebookShare" data-observe-target="FacebookShare.manageGroups.18" type="button" aria-expanded={managing}
              onClick={() => { setManaging(value => !value); setFormError(""); setShowForm(false); }}
              className="min-h-11 shrink-0 text-xs text-brand-blue underline underline-offset-4">{managing ? "Done" : "Manage"}</button>
          </div>
          {managing && <div className="mb-3 flex items-center justify-between gap-3"><p className="text-xs text-neutral-500">Manage your saved communities.</p>
            <button data-observe="FacebookShare" data-observe-target="FacebookShare.groupForm.6" type="button" disabled={loading || !!busy || !loaded}
              aria-expanded={showForm} aria-controls={`${id}-group-form`} onClick={() => { setShowForm(value => !value); setFormError(""); }}
              className="min-h-11 text-xs font-semibold text-brand-blue underline underline-offset-4 disabled:opacity-50">{showForm ? "Hide form" : "Add group"}</button></div>}
          {loading && <p role="status" className="mb-3 text-sm text-neutral-600">Loading saved groups…</p>}
          {!!options.length && <ul className="space-y-2" aria-label="Facebook communities">
            {options.map(group => <li key={group.url} className={`rounded-[var(--radius-btn)] border px-3 ${group.isSelected ? "border-brand-navy/40 bg-brand-tint/35" : "border-brand-border"}`}>
              <label className="flex min-h-14 cursor-pointer items-center gap-3 py-2">
                <input data-observe="FacebookShare" data-observe-target="FacebookShare.community.14" type="checkbox" checked={group.isSelected}
                  disabled={loading || !!busy || !loaded} aria-label={`Share to ${group.name} by default`}
                  onChange={event => void selectCommunity(group, event.target.checked)} className="h-5 w-5 shrink-0 accent-brand-navy disabled:opacity-50" />
                <span className="min-w-0 break-words text-sm font-semibold">{group.name}</span>
              </label>
              {managing && <div className="mb-2 flex flex-wrap items-center gap-x-4 pl-8">
                <a data-observe="FacebookShare" data-observe-target="FacebookShare.openGroup.7" href={group.url} target="_blank" rel="noopener noreferrer"
                  aria-label={`Open Group: ${group.name} (opens in a new tab)`} className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-blue underline underline-offset-4">Open Group</a>
                {group.id && <button data-observe="FacebookShare" data-observe-target="FacebookShare.removeGroup.8" type="button" disabled={!!busy || loading || !loaded}
                  onClick={() => { if (group.id) void removeGroup({ id: group.id }); }} aria-label={`Remove ${group.name}`}
                  className="min-h-11 text-sm text-neutral-600 underline underline-offset-4 disabled:opacity-50">{busy === group.id ? "Removing…" : "Remove"}</button>}
              </div>}
            </li>)}
          </ul>}
          <div className="mt-3 flex items-center justify-between gap-3 text-xs"><p className="text-neutral-500">Your choices are remembered.</p><span className="shrink-0 font-semibold text-brand-navy">{selected.length} selected</span></div>
          {!loading && loaded && !groups.length && <p className="mt-2 text-xs text-neutral-500">No saved groups yet. Select a community above or add your own.</p>}
          {groupsError && <div role="alert" className="mt-3 text-sm text-red-700"><p>{groupsError}</p>
            <button data-observe="FacebookShare" data-observe-target="FacebookShare.retryGroups.9" type="button" disabled={!!busy}
              onClick={() => void loadGroups(true)} className="min-h-11 font-semibold underline">Try again</button>
          </div>}
          {notice && <p role="status" className="mt-2 text-xs text-brand-green">{notice}</p>}
          {managing && showForm && <form id={`${id}-group-form`} data-observe="FacebookShare" data-observe-target="FacebookShare.addGroup.10"
            onSubmit={event => void addGroup(event)} className="mt-4 space-y-3 rounded-[var(--radius-btn)] border border-brand-border p-3">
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
              className="min-h-11 w-full rounded-[var(--radius-btn)] border border-brand-navy px-3 py-3 text-sm font-semibold text-brand-navy disabled:opacity-50">{busy === "add" ? "Saving…" : "Save group"}</button>
          </form>}
        </section>
      </div>
      <footer data-testid="community-share-footer" className="shrink-0 border-t border-brand-border bg-white px-4 py-4 sm:px-5">
        <div className="mb-3 flex items-center justify-between gap-3 text-xs"><p className="font-semibold text-neutral-600">{selected.length} {selected.length === 1 ? "community" : "communities"} selected</p><span className={copied ? "text-brand-green" : "text-neutral-500"}>{readyLabel}</span></div>
        {canContinue && nextGroup ? <a data-observe="FacebookShare" data-observe-target="FacebookShare.shareGroup.15" href={nextGroup.url}
          target="_blank" rel="noopener noreferrer" onClick={continueSharing} aria-label={`${ctaLabel} (opens in a new tab)`} aria-describedby={`${id}-share-help`}
          className="flex min-h-12 w-full items-center justify-center gap-3 rounded-[var(--radius-btn)] bg-brand-pink px-3 py-3 text-center text-sm font-bold text-on-cta">{ctaLabel}<ArrowRightIcon className="h-5 w-5 shrink-0" aria-hidden="true" /></a>
          : <button data-observe="FacebookShare" data-observe-target="FacebookShare.shareGroup.15" type="button" disabled
            className="flex min-h-12 w-full items-center justify-center gap-3 rounded-[var(--radius-btn)] bg-brand-tint px-3 py-3 text-center text-sm font-bold text-brand-navy/50">{ctaLabel}<ArrowRightIcon className="h-5 w-5 shrink-0" aria-hidden="true" /></button>}
        <p id={`${id}-share-help`} className="mt-2 text-center text-xs leading-relaxed text-neutral-500">Open each group, paste your post and publish on Facebook.</p>
        {actionNotice && <p role="status" className="mt-2 text-xs leading-relaxed text-brand-green">{actionNotice}</p>}
      </footer>
    </dialog>
  </div>;
}
