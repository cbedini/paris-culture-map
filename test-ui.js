const fs = require("fs"),
  vm = require("vm"),
  assert = require("node:assert/strict");
const path = __dirname + "/";
class Element {
  constructor(tag = "div", id = "") {
    this.tagName = tag;
    this.id = id;
    this.children = [];
    this.dataset = {};
    this.style = {};
    this.events = {};
    this.className = "";
    this.value = "";
    this.hidden = false;
    this.textContent = "";
    this.classList = { toggle: () => {}, remove: () => {} };
  }
  append(...nodes) {
    this.children.push(...nodes);
  }
  replaceChildren(...nodes) {
    this.children = nodes;
  }
  addEventListener(name, fn) {
    this.events[name] = fn;
  }
  setAttribute() {}
  showModal() {
    this.open = true;
  }
  close() {
    this.open = false;
  }
  getBoundingClientRect() {
    return { width: 700, height: 700, left: 0, top: 0 };
  }
}
const ids = {};
const html = fs.readFileSync(path + "index.html", "utf8");
for (const m of html.matchAll(/\bid="([^"]+)"/g))
  ids[m[1]] = new Element("div", m[1]);
const defaults = {
  location: "Hôtel de Ville, Paris",
  type: "all",
  theme: "all",
  price: "all",
  open: "possible",
  sort: "distance",
  radius: "1",
  minimum: "15",
  duration: "120",
};
for (const [k, v] of Object.entries(defaults)) ids[k].value = v;
const views = ["all", "venues", "galleries", "events", "auctions"].map(
  (view) => {
    const e = new Element("button");
    e.dataset.view = view;
    return e;
  },
);
const doc = {
  getElementById: (id) => ids[id],
  createElement: (tag) => new Element(tag),
  createTextNode: (text) => ({ textContent: text }),
  querySelectorAll: (s) =>
    s === "[data-view]"
      ? views
      : s === ".result-card"
        ? ids.results.children
        : [],
};
const ctx = {
  console,
  document: doc,
  navigator: {},
  URL,
  URLSearchParams,
  Intl,
  Date,
  JSON,
  Number,
  Math,
  Set,
  Map,
  Promise,
  AbortController,
  setTimeout,
  clearTimeout,
  fetch: () => Promise.reject(Error("offline")),
  localStorage: { getItem: () => null, setItem: () => {} },
  DOMParser: class {},
};
ctx.window = ctx;
ctx.globalThis = ctx;
vm.createContext(ctx);
for (const f of [
  "config.js",
  "data.js",
  "gallery-catalog.js",
  "auction-catalog.js",
  "custom-catalog.js",
  "engine.js",
  "app.js",
])
  vm.runInContext(fs.readFileSync(path + f, "utf8"), ctx, { filename: f });
ids.date.value = "2026-12-30";
ids.time.value = "14:00";
ids.time.events.change();
assert.ok(Number(ids.count.textContent) > 15);
ids.galleryCount.onclick();
assert.equal(ids.resultTitle.textContent, "Gallerie nei dintorni");
assert.equal(Number(ids.count.textContent), 101);
assert.equal(ids.open.value, "all");
assert.equal(ids.mapFallback.hidden, false);
const card = ids.results.children[0];
card.events.click();
assert.equal(ids.detail.open, true);
console.log(
  "Smoke test interfaccia offline: 101 gallerie entro 1 km; apertura scheda OK.",
);

ids.detail.close();
ids.radius.value = "8";
ids.auctionCount.onclick();
assert.equal(ids.resultTitle.textContent, "Case d’aste e mostre");
assert.equal(Number(ids.count.textContent), 12);
ids.date.value = "2027-01-21";
ids.time.value = "15:00";
ids.open.value = "possible";
ids.time.events.change();
assert.equal(Number(ids.count.textContent), 2);
const ex = ids.results.children.find((c) =>
  c.children[1].textContent.includes("Classique"),
);
assert.ok(ex.children[1].textContent.includes("Classique"));
ex.events.click();
assert.equal(ids.detail.open, true);
console.log(
  "Smoke test interfaccia: filtro case d’aste, mostra Drouot, orari e scheda OK.",
);
