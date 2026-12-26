/** Non-search UI routes. HTTP headers also cover their redirects and subpages. */
export const NON_SEARCH_PAGE_ROOTS = [
  "/account", "/my-ads", "/login", "/signup", "/post", "/welcome", "/admin",
  "/email-sign-in", "/forgot-password", "/reset-password",
] as const;

export const NON_SEARCH_ROBOTS = { index: false, follow: false } as const;
