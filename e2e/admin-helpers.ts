import type { Page } from "@playwright/test";

/** Data/action tests explicitly open the dashboard tables they inspect. */
export async function openAdminTables(page: Page) {
  if (new URL(page.url()).pathname !== "/admin") return;
  await page.waitForLoadState("networkidle");
  const closed = page.locator("details[data-admin-table]:not([open]) > summary");
  while (await closed.count()) await closed.first().click();
}
