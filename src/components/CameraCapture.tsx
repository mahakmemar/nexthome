"use client";

import { useEffect, useRef, useState } from "react";
import { CameraIcon } from "@heroicons/react/24/solid";

/**
 * Take a photo with the computer's webcam. Shows what the camera sees, and "Take photo" turns the
 * current picture into a file, the same as if it had been chosen from the device.
 * (Phones use their own camera app instead, see PhotosStep.)
 */
export function CameraCapture({ onCapture, onClose }: { onCapture: (file: File) => void; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let cancelled = false;
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: "environment" }, audio: false })
      .then((s) => {
        if (cancelled) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = s;
        if (videoRef.current) videoRef.current.srcObject = s;
      })
      .catch((e: unknown) => {
        const denied = e instanceof DOMException && (e.name === "NotAllowedError" || e.name === "SecurityError");
        setError(
          denied
            ? "The camera is blocked. Allow camera access in your browser, or choose a photo from your files."
            : "We couldn't find a camera. Choose a photo from your files instead.",
        );
      });
    // Let go of the camera when this closes, so its light goes off.
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  function takePhoto() {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d")?.drawImage(video, 0, 0);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        onCapture(new File([blob], `camera-${Date.now()}.jpg`, { type: "image/jpeg" }));
      },
      "image/jpeg",
      0.9,
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Take a photo"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
    >
      <div className="w-full max-w-xl rounded-[var(--radius-card)] bg-white p-4 shadow-xl">
        {error ? (
          <p role="alert" className="py-8 text-center text-sm text-red-600">
            {error}
          </p>
        ) : (
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            onLoadedData={() => setReady(true)}
            className="aspect-video w-full rounded-[var(--radius-btn)] bg-black object-cover"
          />
        )}
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button data-observe="CameraCapture" data-observe-target="CameraCapture.onClose.1"
            type="button"
            onClick={onClose}
            className="rounded-[var(--radius-btn)] border border-brand-border py-3 text-sm font-bold text-neutral-700"
          >
            Cancel
          </button>
          <button data-observe="CameraCapture" data-observe-target="CameraCapture.takePhoto.2"
            type="button"
            onClick={takePhoto}
            disabled={!ready || Boolean(error)}
            className="flex items-center justify-center gap-2 rounded-[var(--radius-btn)] bg-brand-pink py-3 text-sm font-bold text-on-cta disabled:opacity-40"
          >
            <CameraIcon className="h-5 w-5" />
            Take photo
          </button>
        </div>
      </div>
    </div>
  );
}
