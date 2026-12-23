"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { CameraIcon, PhotoIcon, XMarkIcon } from "@heroicons/react/24/solid";
import { CameraCapture } from "@/components/CameraCapture";
import { Continue } from "@/components/wizard/Continue";
import { ACCEPTED_TYPES, MAX_PHOTOS, MAX_UPLOAD_BYTES } from "@/lib/photos";

/**
 * Add up to MAX_PHOTOS photos from the person's own files. Each photo is uploaded
 * as soon as it is chosen; the first one is the cover shown on the ad's card.
 */
export function PhotosStep({
  value,
  onChange,
  onContinue,
  onBusyChange,
  maxPhotos = MAX_PHOTOS,
  oneItemPerPhoto = false,
}: {
  maxPhotos?: number;
  oneItemPerPhoto?: boolean;
  value: string[];
  onChange: (photos: string[]) => void;
  onContinue?: () => void;
  onBusyChange?: (busy: boolean) => void;
}) {
  const [uploading, setUploading] = useState(0);
  useEffect(() => { onBusyChange?.(uploading > 0); }, [uploading, onBusyChange]);
  const [errors, setErrors] = useState<string[]>([]);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  // Phones open their own camera app; a computer shows its webcam in a window of ours.
  const [camera, setCamera] = useState<"phone" | "webcam" | null>(null);
  useEffect(() => {
    const touch = window.matchMedia("(pointer: coarse)").matches;
    setCamera(touch ? "phone" : navigator.mediaDevices ? "webcam" : null);
  }, []);
  // Uploads finish one after another; this keeps the list current between them.
  const current = useRef(value);
  current.current = value;

  const full = value.length + uploading >= maxPhotos;

  async function addFiles(fileList: FileList | File[]) {
    const files = Array.from(fileList);
    const room = maxPhotos - current.current.length - uploading;
    const problems: string[] = [];
    const chosen = files.slice(0, Math.max(room, 0));
    if (files.length > chosen.length) {
      problems.push(`You can add up to ${maxPhotos} photos. Some were skipped.`);
    }

    const valid = chosen.filter((file) => {
      if (!ACCEPTED_TYPES.includes(file.type)) {
        problems.push(`${file.name}: use a JPEG, PNG or WebP photo.`);
        return false;
      }
      if (file.size > MAX_UPLOAD_BYTES) {
        problems.push(`${file.name}: too big. Use a photo under 5 MB.`);
        return false;
      }
      return true;
    });

    setErrors(problems);
    setUploading((n) => n + valid.length);

    for (const file of valid) {
      try {
        const body = new FormData();
        body.append("file", file);
        const res = await fetch("/api/uploads", { method: "POST", body });
        const result = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(result.error ?? "Upload failed");
        const next = [...current.current, result.url as string];
        current.current = next;
        onChange(next);
      } catch (e) {
        setErrors((prev) => [...prev, `${file.name}: ${e instanceof Error ? e.message : "Upload failed"}`]);
      } finally {
        setUploading((n) => n - 1);
      }
    }
  }

  function remove(url: string) {
    setErrors([]); // old messages (like "some were skipped") no longer apply
    onChange(value.filter((u) => u !== url));
  }

  return (
    <div className="px-4 py-6">
      <p className="mb-1 text-center text-sm text-neutral-500">
        {oneItemPerPhoto ? "Each photo creates a separate ad for one item. Add one photo per item. Don’t add multiple views of the same item here." : "Add photos of one item. All photos will appear in the same ad. Take one now or choose from your files."}
      </p>
      <p className="mb-3 text-center text-sm text-neutral-600">
        We’ll automatically fill in {oneItemPerPhoto ? "each item’s" : "your item’s"} title and description from {oneItemPerPhoto ? "its photo" : "your photos"}. You can edit them before publishing.
      </p>
      <p
        aria-live="polite"
        className={`mb-4 text-center text-sm font-medium ${full ? "text-brand-pink-dark" : "text-neutral-700"}`}
      >
        {value.length}/{maxPhotos} {oneItemPerPhoto ? "items" : "photos"}
      </p>

      <label
        htmlFor="photo-input"
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (!full) void addFiles(e.dataTransfer.files);
        }}
        className={`flex cursor-pointer flex-col items-center gap-2 rounded-[var(--radius-card)] border-2 border-dashed px-4 py-8 text-center ${
          dragging ? "border-brand-blue bg-blue-50" : "border-brand-border bg-neutral-50"
        } ${full ? "pointer-events-none opacity-50" : ""}`}
      >
        <PhotoIcon className="h-10 w-10 text-neutral-400" />
        <span className="text-base font-semibold text-brand-blue">Choose photos from your files</span>
        <span className="text-xs text-neutral-500">JPEG, PNG or WebP, up to 5 MB each</span>
        <input data-observe="PhotosStep" data-observe-target="PhotosStep.change.1"
          ref={inputRef}
          id="photo-input"
          type="file"
          multiple
          accept={ACCEPTED_TYPES.join(",")}
          disabled={full}
          className="sr-only"
          onChange={(e) => {
            if (e.target.files) void addFiles(e.target.files);
            e.target.value = ""; // lets the same file be chosen again
          }}
        />
      </label>

      {camera && (
        <>
          <button data-observe="PhotosStep" data-observe-target="PhotosStep.click.1"
            type="button"
            disabled={full}
            onClick={() => (camera === "phone" ? cameraInputRef.current?.click() : setCameraOpen(true))}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-[var(--radius-btn)] border border-brand-navy py-3 text-base font-bold text-brand-navy disabled:opacity-40"
          >
            <CameraIcon className="h-5 w-5" />
            Take a photo
          </button>
          {/* On a phone this opens the camera straight away. */}
          <input data-observe="PhotosStep" data-observe-target="PhotosStep.change.2"
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            data-testid="camera-input"
            aria-label="Picture from the camera"
            className="sr-only"
            tabIndex={-1}
            onChange={(e) => {
              if (e.target.files) void addFiles(e.target.files);
              e.target.value = "";
            }}
          />
        </>
      )}
      {cameraOpen && (
        <CameraCapture
          onClose={() => setCameraOpen(false)}
          onCapture={(file) => {
            setCameraOpen(false);
            void addFiles([file]);
          }}
        />
      )}

      {errors.length > 0 && (
        <ul role="alert" className="mt-3 space-y-1 text-sm text-red-600">
          {errors.map((message, i) => (
            <li key={i}>{message}</li>
          ))}
        </ul>
      )}

      {(value.length > 0 || uploading > 0) && (
        <ul className="mt-5 grid grid-cols-3 gap-2">
          {value.map((url, i) => (
            <li key={url} className="relative aspect-square overflow-hidden rounded-[var(--radius-btn)] bg-neutral-100">
              <Image src={url} alt={`${oneItemPerPhoto ? "Item" : "Photo"} ${i + 1}`} fill sizes="140px" unoptimized className="object-cover" />
              {!oneItemPerPhoto && i === 0 && (
                <span className="absolute inset-x-0 bottom-0 bg-black/60 py-0.5 text-center text-[11px] font-semibold text-white">
                  Cover
                </span>
              )}
              {!oneItemPerPhoto && i > 0 && <button data-observe="PhotosStep" data-observe-target="PhotosStep.cover.3"
                type="button" onClick={() => onChange([url, ...value.filter(photo => photo !== url)])}
                className="absolute inset-x-0 bottom-0 bg-black/70 py-1 text-center text-xs font-semibold text-white">
                Make cover
              </button>}
              {oneItemPerPhoto && <span className="absolute bottom-0 inset-x-0 bg-black/70 py-1 text-center text-xs font-semibold text-white">Item {i + 1}</span>}
              <button data-observe="PhotosStep" data-observe-target="PhotosStep.remove.2"
                type="button"
                onClick={() => remove(url)}
                aria-label={`Remove photo ${i + 1}`}
                className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-white"
              >
                <XMarkIcon className="h-4 w-4" />
              </button>
            </li>
          ))}
          {Array.from({ length: uploading }, (_, i) => (
            <li
              key={`uploading-${i}`}
              aria-label="Uploading"
              className="flex aspect-square animate-pulse items-center justify-center rounded-[var(--radius-btn)] bg-neutral-200 text-xs text-neutral-500"
            >
              Uploading...
            </li>
          ))}
        </ul>
      )}

      {value.length === 0 && uploading === 0 && (
        <p className="mt-4 text-center text-xs text-neutral-500">Add at least one photo to continue.</p>
      )}

      {onContinue && <Continue onClick={onContinue} disabled={value.length === 0 || uploading > 0} />}
    </div>
  );
}
