import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { chromium, expect, type Browser, type Route } from "@playwright/test";

// Exercise the real controlled React component in Chrome without a database,
// uploaded personal photos, or paid calls to the photo-analysis service.
let browser: Browser;
let javascript: string;
before(async () => {
  const bundle = await build({
    stdin: {
      contents: `import React, {useState} from 'react';
        import {createRoot} from 'react-dom/client';
        import {DetailsStep} from './src/components/wizard/DetailsStep';
        function App() {
          const [data, setData] = useState({...window.initialDetails, size: 'M'});
          return <DetailsStep {...data} photos={['/uploads/item.png']}
            onChange={patch => setData(previous => ({...previous, ...patch}))}
            onContinue={() => {}} />;
        }
        createRoot(document.getElementById('root')).render(<App/>);`,
      resolveDir: process.cwd(), loader: "tsx",
    },
    alias: { "@": `${process.cwd()}/src` },
    bundle: true, write: false, platform: "browser", jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"' },
  });
  javascript = bundle.outputFiles[0].text;
  browser = await chromium.launch({ channel: "chrome", headless: true });
});
after(async () => { await browser?.close(); });

const suggestion = { title: "Wooden rocking horse", description: "A cheerful wooden rocking horse for a playful space." };
async function open(initial: {title: string; description: string}, respond: (route: Route) => Promise<void>) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.route("http://photo.test/**", async route => {
    if (route.request().url().endsWith("/api/ads/describe")) return respond(route);
    await route.fulfill({ contentType: "text/html", body: '<div id="root"></div>' });
  });
  await page.goto("http://photo.test/");
  await page.evaluate(data => { Object.assign(window, { initialDetails: data }); }, initial);
  await page.addScriptTag({ content: javascript });
  return page;
}

for (const initial of [
  { title: "", description: "" },
  { title: "My own title", description: "" },
  { title: "", description: "My own description" },
]) {
  test(`autofills missing fields and preserves existing text: ${JSON.stringify(initial)}`, async () => {
    const page = await open(initial, async route => {
      assert.deepEqual(route.request().postDataJSON(), {photos: ["/uploads/item.png"]});
      await route.fulfill({ json: suggestion });
    });
    try {
      await expect(page.getByTestId("suggestion-status")).toContainText("Suggested from your photo");
      await expect(page.locator("input")).toHaveValue(initial.title || suggestion.title);
      await expect(page.locator("textarea")).toHaveValue(initial.description || suggestion.description);
    } finally { await page.close(); }
  });
}

test("a late response preserves text typed during analysis", async () => {
  let release!: () => void;
  const wait = new Promise<void>(resolve => { release = resolve; });
  const page = await open({title: "", description: ""}, async route => {
    await wait;
    await route.fulfill({json: suggestion});
  });
  try {
    await expect(page.getByTestId("suggestion-status")).toContainText("Filling in");
    await page.locator("input").fill("My typed title");
    await page.locator("textarea").fill("My typed description");
    release();
    await expect(page.getByTestId("suggestion-status")).toContainText("Suggested from your photo");
    await expect(page.locator("input")).toHaveValue("My typed title");
    await expect(page.locator("textarea")).toHaveValue("My typed description");
  } finally { release(); await page.close(); }
});

for (const failure of ["unavailable", "incomplete"]) {
  test(`retries ${failure} photo suggestions without losing existing text`, async () => {
    let calls = 0;
    const page = await open({title: "My title", description: ""}, async route => {
      calls++;
      if (calls > 1) await route.fulfill({json: suggestion});
      else if (failure === "unavailable") await route.fulfill({status: 503, json: {error: "Unavailable"}});
      else await route.fulfill({json: {title: "Wrong title"}});
    });
    try {
      await expect(page.getByTestId("suggestion-status")).toContainText("couldn't fill in");
      await expect(page.locator("textarea")).toHaveValue("");
      await page.getByRole("button", {name: "Try again"}).click();
      await expect(page.getByTestId("suggestion-status")).toContainText("Suggested from your photo");
      await expect(page.locator("input")).toHaveValue("My title");
      await expect(page.locator("textarea")).toHaveValue(suggestion.description);
      assert.equal(calls, 2);
    } finally { await page.close(); }
  });
}

test("completed details do not request another suggestion", async () => {
  let calls = 0;
  const page = await open({title: "My title", description: "My description"}, async route => {
    calls++;
    await route.fulfill({json: suggestion});
  });
  try {
    await expect(page.locator("textarea")).toHaveValue("My description");
    await expect(page.getByTestId("suggestion-status")).toHaveCount(0);
    assert.equal(calls, 0);
  } finally { await page.close(); }
});
