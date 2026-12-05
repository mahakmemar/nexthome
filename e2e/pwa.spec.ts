import { test, expect } from '@playwright/test';
import { loadScenario, newPage, pageAs } from './sim';
import sharp from 'sharp';

test('installable manifest, icons and service worker are available @desktop', async ({ request }) => {
  const response = await request.get('/manifest.webmanifest');
  expect(response.ok()).toBeTruthy();
  const manifest = await response.json();
  expect(manifest.display).toBe('standalone');
  expect(manifest.scope).toBe('/');
  for (const icon of manifest.icons) {
    const response = await request.get(icon.src);
    expect(response.ok()).toBeTruthy();
    const metadata = await sharp(await response.body()).metadata();
    expect(`${metadata.width}x${metadata.height}`).toBe(icon.sizes);
  }
  const worker = await request.get('/sw.js');
  expect(worker.headers()['cache-control']).toContain('no-store');
  expect(await worker.text()).toContain('notificationclick');
});

test('Account has Privacy and setup; location prompts only after a tap and denial preserves manual search @desktop', async ({ browser, request }) => {
  await loadScenario(request, 'empty');
  const page = await newPage(browser);
  await page.addInitScript(() => {
    let calls = 0;
    Object.defineProperty(window, 'locationCalls', { get: () => calls });
    Object.defineProperty(navigator.geolocation, 'getCurrentPosition', { value: (_success: unknown, failure: (error: object) => void) => { calls++; failure({ code: 1 }); } });
    Object.defineProperty(navigator.permissions, 'query', { value: async () => ({ state: 'prompt' }) });
  });
  await page.goto('/');
  await page.getByPlaceholder('Search your area or address').focus();
  expect(await page.evaluate(() => (window as unknown as { locationCalls: number }).locationCalls)).toBe(0);
  await expect(page.getByRole('link', { name: 'Privacy', exact: true })).toHaveCount(0);
  await page.goto('/account');
  await expect(page.getByRole('link', { name: 'Privacy', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'App, notifications & location' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Enable location', exact: true }).click();
  await expect(dialog.getByRole('alert')).toContainText('Location is blocked');
  expect(await page.evaluate(() => (window as unknown as { locationCalls: number }).locationCalls)).toBe(1);
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  await page.goto('/');
  await page.getByPlaceholder('Search your area or address').fill('Vancouver');
  await expect(page.getByPlaceholder('Search your area or address')).toHaveValue('Vancouver');
  await page.context().close();
});

test('iPhone guidance requires installation before offering notification permission', async ({ browser, request }) => {
  await loadScenario(request, 'empty');
  const page = await pageAs(browser, 'poster');
  await page.addInitScript(() => Object.defineProperty(navigator, 'userAgent', { value: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1' }));
  await page.goto('/account');
  await page.getByRole('button', { name: 'App, notifications & location' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('Add to Home Screen', { exact: true })).toBeVisible();
  await expect(dialog.getByText(/install the app first, then open its Home Screen icon/)).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Enable notifications', exact: true })).toHaveCount(0);
  await page.context().close();
});

test('offline navigation shows a neutral reconnect page without account details', async ({ browser, request }) => {
  await loadScenario(request, 'empty');
  const page = await pageAs(browser, 'poster');
  await page.goto('/account');
  await page.evaluate(async () => { await navigator.serviceWorker.ready; if (!navigator.serviceWorker.controller) await new Promise<void>(resolve => navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true })); });
  await page.context().setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: "You're offline" })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Try again' })).toBeVisible();
  await expect(page.getByText('Your pick-up record:')).toHaveCount(0);
  await page.context().close();
});
