/** Only the two public ad-creation flows offer immediate new-account signup. */
export const POSTING_SIGNUP_PATHS = ["/post", "/post/several"] as const;
export function isPostingSignupNext(next: unknown): next is typeof POSTING_SIGNUP_PATHS[number] {
  return typeof next === "string" && (POSTING_SIGNUP_PATHS as readonly string[]).includes(next);
}
