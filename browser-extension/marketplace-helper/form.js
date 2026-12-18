(() => {
  const clean = value => value.replace(/\s+/g, " ").trim().toLowerCase().replace(/[＊*:]$/, "").trim();
  function names(element) {
    const labels = [...(element.labels ? Array.from(element.labels) : []), element.closest("label")].filter(Boolean);
    return [element.getAttribute("aria-label"), element.getAttribute("placeholder"),
      ...(element.labels ? Array.from(element.labels, label => label.textContent) : []),
      element.closest("label")?.textContent,
      ...labels.flatMap(label => Array.from(label.querySelectorAll("span")).filter(span => !span.querySelector("span")).map(span => span.textContent)),
      ...(element.getAttribute("aria-labelledby") || "").split(/\s+/).map(id => document.getElementById(id)?.textContent),
    ].filter(Boolean).map(clean);
  }
  function findField(name) {
    const matches = Array.from(document.querySelectorAll('input:not([type="hidden"]):not([type="file"]):not([type="password"]):not([type="email"]), textarea, [contenteditable="true"][role="textbox"]')).filter(element =>
      !element.disabled && !element.readOnly && element.getAttribute("aria-disabled") !== "true" && element.getClientRects().length && names(element).some(value => value === name || value === `${name} (required)` || value === `${name} (optional)`));
    return matches.length === 1 ? matches[0] : null;
  }
  function read(element) { return "value" in element ? element.value : element.textContent || ""; }
  function write(element, value) {
    if (read(element) === value) return;
    if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
      const prototype = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(prototype, "value").set.call(element, value);
      element.dispatchEvent(new Event("input", { bubbles: true }));
      element.dispatchEvent(new Event("change", { bubbles: true }));
    } else {
      element.focus();
      document.execCommand("insertText", false, value);
      if (read(element) !== value) { element.textContent = value; element.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: value })); }
    }
  }
  function fields() {
    const title = findField("title"), price = findField("price"), description = findField("description");
    return title && price && description ? { title, price, description } : null;
  }
  function fill(controls, listing) {
    const expected = { title: listing.title, price: String(listing.price), description: listing.description };
    const fresh = !read(controls.title).trim() && !read(controls.description).trim();
    for (const name of Object.keys(expected)) {
      const current = read(controls[name]).trim();
      if (current && current !== expected[name] && !(name === "price" && /^(?:CA\$|CAD\s*|\$)?0(?:[.,]0+)?$/i.test(current) && fresh)) throw new Error("This form already has different details. Start a new empty Marketplace listing, then return to SwapCommunity and try again.");
    }
    for (const name of Object.keys(expected)) write(controls[name], expected[name]);
    return () => Object.keys(expected).every(name => read(controls[name]) === expected[name]);
  }
  function photoInput() {
    return Array.from(document.querySelectorAll('input[type="file"]')).find(input => !input.disabled && /image|\.jpe?g|\.png|\.webp/i.test(input.accept));
  }
  globalThis.SwapMarketplaceForm = { fields, fill, photoInput };
})();
