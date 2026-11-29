/** The SwapCommunity mark: a hang tag, the kind tied to a chair left out on the curb. */
export function TagMark({ className = "h-6 w-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <path d="M3 9.5A3.5 3.5 0 0 1 6.5 6H20l9 10-9 10H6.5A3.5 3.5 0 0 1 3 22.5z" fill="currentColor" />
      <circle cx="21" cy="16" r="2.7" fill="var(--tag-hole, #ffffff)" />
    </svg>
  );
}
