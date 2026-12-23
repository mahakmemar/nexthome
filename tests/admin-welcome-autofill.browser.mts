import { before, after, test } from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { chromium, expect, type Browser, type Page, type Route } from "@playwright/test";

let browser: Browser;
let javascript: string;
before(async () => {
  const result = await build({
    stdin: { contents: `import React from 'react'; import {createRoot} from 'react-dom/client';
      import {AdminWelcomeInvites} from './src/components/AdminWelcomeInvites';
      createRoot(document.getElementById('root')).render(<AdminWelcomeInvites invites={[]}/>);`,
      loader: "tsx", resolveDir: process.cwd() },
    alias: { "@": `${process.cwd()}/src` },
    bundle: true, write: false, platform: "browser", jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"' },
    plugins: [{ name: "next-adapters", setup(build) {
      build.onResolve({filter: /^next\/(navigation|image)$/}, args => ({path: args.path, namespace: "test-next"}));
      build.onLoad({filter: /.*/, namespace: "test-next"}, args => ({
        contents: args.path.endsWith("navigation") ? "export const useRouter=()=>({refresh(){}});"
          : "import React from 'react'; export default function Image(props){return React.createElement('img',props)}",
        resolveDir: process.cwd(), loader: "js",
      }));
    } }],
  });
  javascript = result.outputFiles[0].text;
  browser = await chromium.launch({channel: "chrome", headless: true});
});
after(async () => { await browser?.close(); });
const file = (name = "horse.png") => ({name, mimeType: "image/png", buffer: Buffer.from("test-only-photo")});
const answer = (title = "Rocking horse") => ({title, description: `A lovely ${title.toLowerCase()} for its next home.`});
async function open(respond: (route: Route) => Promise<void>) {
  const page = await browser.newPage({viewport: {width: 390, height: 844}});
  let uploads = 0;
  await page.route("http://admin.test/**", async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/uploads") return route.fulfill({json: {url: `/uploads/item-${++uploads}.png`}});
    if (path === "/api/ads/describe") return respond(route);
    if (route.request().method() !== "GET") throw Error(`Unexpected mutation ${path}`);
    return route.fulfill({contentType: "text/html", body: '<div id="root"></div>'});
  });
  await page.goto("http://admin.test/");
  await page.addScriptTag({content: javascript});
  return page;
}
const upload = (page: Page, files = [file()]) => page.getByLabel(/Add items \(one photo/).setInputFiles(files);

test("upload starts title and description autofill immediately without another click", async () => {
  let release!: () => void;
  const waiting = new Promise<void>(resolve => { release = resolve; });
  const page = await open(async route => {
    assert.deepEqual(route.request().postDataJSON(), {photos: ["/uploads/item-1.png"]});
    await waiting; await route.fulfill({json: answer()});
  });
  try {
    await upload(page);
    await expect(page.getByRole("status")).toContainText("Filling in the title and description");
    await expect(page.getByLabel("Title", {exact: true})).toBeDisabled();
    release();
    await expect(page.getByLabel("Title", {exact: true})).toHaveValue("Rocking horse");
    await expect(page.getByRole("textbox", {name: "Description", exact: true})).toHaveValue(answer().description);
    await expect(page.getByLabel("Title", {exact: true})).toBeEnabled();
    await expect(page.getByLabel("Private welcome link")).toHaveCount(0);
  } finally { release(); await page.close(); }
});

test("multiple photos fill the corresponding ads independently", async () => {
  const page = await open(async route => {
    const number = route.request().postDataJSON().photos[0].includes("item-1") ? 1 : 2;
    await route.fulfill({json: answer(`Item ${number}`)});
  });
  try {
    await upload(page, [file("one.png"), file("two.png")]);
    await expect(page.getByLabel("Title", {exact: true}).nth(0)).toHaveValue("Item 1");
    await expect(page.getByLabel("Title", {exact: true}).nth(1)).toHaveValue("Item 2");
    await expect(page.getByRole("textbox", {name: "Description", exact: true}).nth(1)).toHaveValue(answer("Item 2").description);
  } finally { await page.close(); }
});

for (const failure of ["service failure", "incomplete response"]) {
  test(`${failure} keeps the photo and permits retry without overwriting edits`, async () => {
    let calls = 0;
    const page = await open(async route => {
      if (++calls > 1) return route.fulfill({json: answer()});
      if (failure === "service failure") return route.fulfill({status: 503, json: {error: "Unavailable"}});
      return route.fulfill({json: {title: "Incomplete"}});
    });
    try {
      await upload(page);
      await expect(page.getByRole("status")).toContainText("couldn’t fill in");
      await expect(page.getByRole("img", {name: "Item 1"})).toHaveCount(1);
      await page.getByLabel("Title", {exact: true}).fill("My own title");
      await page.getByRole("button", {name: "Try again"}).click();
      await expect(page.getByRole("status")).toContainText("filled in from your photo");
      await expect(page.getByLabel("Title", {exact: true})).toHaveValue("My own title");
      await expect(page.getByRole("textbox", {name: "Description", exact: true})).toHaveValue(answer().description);
      assert.equal(calls, 2);
    } finally { await page.close(); }
  });
}

test("extra photos keep the existing title and description", async () => {
  let calls = 0;
  const page = await open(async route => { calls++; await route.fulfill({json: answer()}); });
  try {
    await upload(page);
    await expect(page.getByLabel("Title", {exact: true})).toBeEnabled();
    await expect(page.getByLabel("Title", {exact: true})).toHaveValue("Rocking horse");
    await page.getByLabel("Title", {exact: true}).fill("My title");
    await page.getByLabel("More photos for this ad").setInputFiles(file("extra.png"));
    await expect(page.getByRole("img", {name: "Item 1"})).toHaveCount(2);
    await expect(page.getByLabel("Title", {exact: true})).toBeEnabled();
    await expect(page.getByLabel("Title", {exact: true})).toHaveValue("My title");
    await expect(page.getByRole("textbox", {name: "Description", exact: true})).toHaveValue(answer().description);
    assert.equal(calls, 1);
  } finally { await page.close(); }
});
