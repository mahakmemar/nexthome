"use client";

import Image from "next/image";
import { useEffect, useId, useRef, useState, type TouchEvent } from "react";
import { ArrowsPointingOutIcon, ChevronLeftIcon, ChevronRightIcon, XMarkIcon } from "@heroicons/react/24/outline";

export function PhotoCarousel({ photos, alt }: { photos: string[]; alt: string }) {
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);
  const [motion, setMotion] = useState({ offset: 0, animate: false });
  const dialog = useRef<HTMLDialogElement>(null);
  const preview = useRef<HTMLButtonElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const touchStart = useRef<{ x: number; y: number; id: number; width: number; horizontal: boolean } | null>(null);
  const settling = useRef<{ direction: number; timer: ReturnType<typeof setTimeout> } | null>(null);
  const suppressClick = useRef(false);
  const headingId = useId();

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previous; };
  }, [open]);

  useEffect(() => () => {
    if (settling.current) clearTimeout(settling.current.timer);
  }, []);

  function finishMotion() {
    const pending = settling.current;
    if (!pending) return;
    clearTimeout(pending.timer);
    settling.current = null;
    if (pending.direction) setActive(index => (index + pending.direction + photos.length) % photos.length);
    setMotion({ offset: 0, animate: false });
  }

  function settlePhoto(direction: number, width: number) {
    finishMotion();
    touchStart.current = null;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      if (direction) setActive(index => (index + direction + photos.length) % photos.length);
      setMotion({ offset: 0, animate: false });
      return;
    }
    setMotion({ offset: -direction * width, animate: true });
    settling.current = { direction, timer: setTimeout(finishMotion, 240) };
  }

  function showPhoto() {
    finishMotion();
    touchStart.current = null;
    setMotion({ offset: 0, animate: false });
    setOpen(true);
    dialog.current?.showModal();
  }

  function movePhoto(direction: number) {
    if (photos.length < 2) return;
    settlePhoto(direction, (open ? viewport.current : preview.current)?.clientWidth ?? 0);
  }

  function cancelSwipe() {
    touchStart.current = null;
    setMotion({ offset: 0, animate: true });
  }

  const swipeHandlers = {
    onTouchStart(event: TouchEvent<HTMLElement>) {
      suppressClick.current = false;
      finishMotion();
      touchStart.current = null;
      setMotion({ offset: 0, animate: false });
      if (photos.length < 2 || event.touches.length !== 1) return;
      const touch = event.touches[0];
      touchStart.current = { x: touch.clientX, y: touch.clientY, id: touch.identifier, width: event.currentTarget.clientWidth, horizontal: false };
    },
    onTouchMove(event: TouchEvent<HTMLElement>) {
      const start = touchStart.current;
      if (!start) return;
      // Once a gesture becomes a scroll or pinch, leave it to the browser.
      if (event.touches.length !== 1) { cancelSwipe(); return; }
      const dx = event.touches[0].clientX - start.x;
      const dy = event.touches[0].clientY - start.y;
      if (!start.horizontal) {
        if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) { cancelSwipe(); return; }
        if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
        start.horizontal = true;
      }
      suppressClick.current = true;
      setMotion({ offset: Math.max(-start.width, Math.min(start.width, dx)), animate: false });
    },
    onTouchEnd(event: TouchEvent<HTMLElement>) {
      const start = touchStart.current;
      touchStart.current = null;
      if (!start || event.touches.length > 0) return;
      const touch = Array.from(event.changedTouches).find(touch => touch.identifier === start.id);
      if (!touch) return;
      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;
      const direction = Math.abs(dx) >= 40 && Math.abs(dx) >= Math.abs(dy) * 1.5 ? (dx < 0 ? 1 : -1) : 0;
      if (direction || start.horizontal) {
        suppressClick.current = true;
        settlePhoto(direction, start.width);
      }
    },
    onTouchCancel: cancelSwipe,
  };

  function renderPhotos(fullScreen = false) {
    return <span
      data-testid={fullScreen ? "full-photo-track" : "preview-photo-track"}
      className={`relative flex h-full w-full ${motion.animate ? "transition-transform duration-200 ease-out motion-reduce:transition-none" : ""}`}
      style={{ transform: `translate3d(calc(${photos.length > 1 ? "-100%" : "0%"} + ${motion.offset}px), 0, 0)` }}
      onTransitionEnd={event => { if (event.target === event.currentTarget) finishMotion(); }}
    >
      {(photos.length > 1 ? [-1, 0, 1] : [0]).map(offset => {
        const index = (active + offset + photos.length) % photos.length;
        return <span key={photos.length === 2 && offset === 1 ? `${index}-duplicate` : index}
          aria-hidden={offset !== 0} className="relative block h-full w-full shrink-0">
          <Image src={photos[index]} alt={offset === 0 ? alt : ""} fill
            sizes={fullScreen ? "100vw" : "(min-width: 768px) 50vw, 100vw"}
            unoptimized={fullScreen} loading="eager" fetchPriority={offset === 0 ? "high" : "low"}
            className={fullScreen ? "object-contain" : "object-cover"} draggable={false} />
        </span>;
      })}
    </span>;
  }

  if (photos.length === 0) {
    return <div className="h-72 w-full bg-neutral-200 desktop:h-[28rem]" />;
  }

  return (
    <div>
      <button ref={preview} data-observe="PhotoCarousel" data-observe-target="PhotoCarousel.open.2"
        {...swipeHandlers}
        type="button" onClick={event => {
          if (suppressClick.current && event.detail > 0) { suppressClick.current = false; return; }
          showPhoto();
        }} aria-haspopup="dialog" aria-label={`View full photo ${active + 1} of ${photos.length}`}
        style={{ touchAction: "pan-y pinch-zoom" }}
        className="relative block h-72 w-full cursor-zoom-in overflow-hidden bg-neutral-900 desktop:h-[28rem] desktop:rounded-[var(--radius-card)]">
        {renderPhotos()}
        <span className="absolute bottom-3 right-3 flex items-center gap-2 rounded-full bg-black/70 px-3 py-2 text-xs font-semibold text-white">
          <ArrowsPointingOutIcon aria-hidden="true" className="h-4 w-4" />View full photo
        </span>
      </button>
      {photos.length > 1 && (
        <div className="flex gap-2 overflow-x-auto px-4 py-3 desktop:px-0">
          {photos.map((src, i) => (
            <button data-observe="PhotoCarousel" data-observe-target="PhotoCarousel.setActive.1"
              key={src}
              type="button" aria-label={`Show photo ${i + 1}`} aria-pressed={i === active}
              onClick={() => { finishMotion(); touchStart.current = null; setMotion({ offset: 0, animate: false }); setActive(i); }}
              className={`relative h-16 w-16 flex-none overflow-hidden rounded-[var(--radius-btn)] border-2 ${
                i === active ? "border-brand-navy" : "border-transparent"
              }`}
            >
              <Image src={src} alt={`${alt} ${i + 1}`} fill sizes="64px" className="object-cover" />
            </button>
          ))}
        </div>
      )}
      <dialog ref={dialog} aria-labelledby={headingId} onClose={() => { finishMotion(); cancelSwipe(); setOpen(false); }}
        onKeyDown={event => {
          if (photos.length > 1 && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
            event.preventDefault();
            movePhoto(event.key === "ArrowLeft" ? -1 : 1);
          }
        }}
        className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden border-0 bg-black p-0 text-white backdrop:bg-black/90">
        <div className="grid h-full grid-rows-[auto_minmax(0,1fr)_auto]">
          <header className="flex items-center gap-3 px-4 pb-3 pt-[max(1rem,env(safe-area-inset-top))]">
            <h2 id={headingId} className="sr-only">Photo viewer</h2>
            <p className="min-w-0 flex-1 truncate text-sm font-semibold">{alt}</p>
            <button data-observe="PhotoCarousel" data-observe-target="PhotoCarousel.close.4"
              type="button" onClick={() => dialog.current?.close()} aria-label="Close photo viewer"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/15">
              <XMarkIcon aria-hidden="true" className="h-6 w-6" />
            </button>
          </header>
          <div ref={viewport} {...swipeHandlers} style={{ touchAction: "pan-y pinch-zoom" }}
            className="min-h-0 overflow-hidden overscroll-contain" data-testid="photo-viewport">
            {open && renderPhotos(true)}
          </div>
          <footer className="flex min-h-16 items-center justify-center gap-5 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
            {photos.length > 1 && <button data-observe="PhotoCarousel" data-observe-target="PhotoCarousel.previous.5"
              type="button" onClick={() => movePhoto(-1)} aria-label="Previous photo"
              className="flex h-11 w-11 items-center justify-center rounded-full bg-white/15">
              <ChevronLeftIcon aria-hidden="true" className="h-6 w-6" />
            </button>}
            <p role="status" className="text-sm tabular-nums">Photo {active + 1} of {photos.length}</p>
            {photos.length > 1 && <button data-observe="PhotoCarousel" data-observe-target="PhotoCarousel.next.6"
              type="button" onClick={() => movePhoto(1)} aria-label="Next photo"
              className="flex h-11 w-11 items-center justify-center rounded-full bg-white/15">
              <ChevronRightIcon aria-hidden="true" className="h-6 w-6" />
            </button>}
          </footer>
        </div>
      </dialog>
    </div>
  );
}
