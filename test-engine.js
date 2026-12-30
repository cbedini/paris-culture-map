const assert = require("node:assert/strict");
const E = require("./engine.js");
const p = {
  kind: "venue",
  hours: {
    slots: [["Tu-Su", "10:00", "18:00"]],
    entry: 30,
    evacuation: 15,
    closed: ["01-01"],
  },
};
assert.equal(
  E.assess(p, "2026-12-30", 16 * 60, 120, 30, 10).status,
  "possible",
);
assert.equal(E.assess(p, "2026-12-30", 16 * 60, 120, 30, 10).available, 95);
assert.equal(
  E.assess(p, "2026-12-30", 17 * 60 + 35, 60, 15, 2).status,
  "closed",
);
assert.equal(E.assess(p, "2026-12-28", 13 * 60, 120, 30, 10).status, "closed");
assert.equal(E.assess(p, "2027-01-01", 13 * 60, 120, 30, 10).status, "closed");
assert.equal(
  E.assess({ kind: "venue" }, "2026-12-30", 13 * 60, 120, 30, 10).status,
  "unknown",
);
assert.equal(
  E.assess(p, "2026-12-30", 9 * 60 + 30, 120, 30, 10).visitStart,
  600,
);
assert.equal(E.parseOSM("Tu-Su 10:00-18:00; PH off").slots.length, 1);
assert.equal(E.parseOSM("sunrise-sunset"), null);
assert.equal(E.parseOSM("Mo-Su 22:00-02:00"), null);
assert.equal(
  E.windows(
    { kind: "event", from: "2026-01-01", to: "2026-01-03" },
    "2026-02-01",
  ).known,
  true,
);
assert.equal(E.parisParts("2026-12-30T12:00:00Z").time, "13:00");
assert.equal(E.parisParts("2026-07-30T12:00:00Z").time, "14:00");
assert.equal(E.walk(1), 17);
assert.equal(E.safeUrl("javascript:alert(1)"), null);
console.log("14 verifiche del motore: OK");
assert.equal(
  E.windows(
    { kind: "venue", hours: E.parseOSM("Mo-Su 10:00-18:00; We off") },
    "2026-12-30",
  ).slots.length,
  0,
);
assert.equal(
  E.windows(
    {
      kind: "venue",
      hours: {
        slots: [["Tu-Sa", "10:00", "19:00"]],
        unknownDays: ["Su", "Mo"],
        directorySchedule: true,
      },
    },
    "2026-12-28",
  ).known,
  false,
);
assert.equal(
  E.windows(
    {
      kind: "venue",
      hours: { slots: [["Tu-Sa", "10:00", "19:00"]], directorySchedule: true },
    },
    "2027-01-01",
  ).known,
  false,
);
const g1 = {
  id: "a",
  kind: "venue",
  name: "Galerie Templon",
  type: "gallery",
  address: "30 rue Beaubourg 75003 Paris",
  lat: 48.861,
  lon: 2.353,
  price: { codes: ["unknown"] },
  hours: null,
};
const g2 = {
  ...g1,
  id: "b",
  name: "Templon",
  address: "30 Rue Beaubourg",
  lat: 48.86105,
  lon: 2.35305,
  price: { codes: ["free"] },
  hours: { slots: [["Tu-Sa", "10:00", "19:00"]] },
  sourceUrl: "https://example.com/gallery",
};
assert.equal(E.sameVenue(g1, g2), true);
assert.equal(
  E.sameVenue(g1, { ...g2, address: "28 rue du Grenier Saint-Lazare" }),
  false,
);
const merged = E.mergeVenueCatalog([g1], [g2]);
assert.equal(merged.length, 1);
assert.equal(merged[0].price.codes[0], "free");
assert.equal(merged[0].hours.slots.length, 1);
global.window = {};
require("./data.js");
require("./gallery-catalog.js");
const all = E.mergeVenueCatalog(
  window.PCM_DATA.venues,
  window.PCM_GALLERY_DATA.venues,
);
const gallery = all.filter((v) => v.type === "gallery");
assert.equal(new Set(all.map((v) => v.id)).size, all.length);
assert.ok(gallery.length >= 250);
assert.ok(
  gallery.filter((v) => E.distance([48.8566, 2.3522], [v.lat, v.lon]) <= 1)
    .length >= 50,
);
for (const v of gallery) {
  assert.ok(Number.isFinite(v.lat) && Number.isFinite(v.lon));
  for (const rule of v.hours?.slots || [])
    assert.ok(E.minutes(rule[1]) < E.minutes(rule[2]));
}
console.log(
  "Catalogo gallerie, deduplicazione, filtri di distanza e appuntamento: OK (" +
    gallery.length +
    " sedi)",
);

// Case d'asta: l'apertura degli uffici non implica una mostra visitabile.
require("./auction-catalog.js");
require("./custom-catalog.js");
const A = window.PCM_AUCTION_DATA;
assert.equal(A.venues.length, 12);
assert.equal(A.events.length, 5);
const allAuction = E.mergeVenueCatalog(all, A.venues);
assert.equal(allAuction.filter((v) => v.type === "auction").length, 12);
const drouot = A.venues.find((v) => v.id === "auction-drouot");
assert.equal(E.windows(drouot, "2026-12-30").known, true);
assert.equal(E.assess(drouot, "2026-12-30", 600, 120, 15, 5).status, "closed");
assert.equal(E.assess(drouot, "2027-01-08", 600, 120, 15, 5).status, "unknown");
const preview = A.events.find((v) => v.preview);
const a = E.assess(preview, "2027-01-21", 18 * 60, 120, 15, 10);
assert.equal(a.status, "possible");
assert.equal(a.closing, 20 * 60);
assert.equal(
  E.assess(preview, "2027-01-22", 13 * 60, 60, 15, 0).status,
  "closed",
);
assert.equal(
  E.assess(preview, "2027-01-23", 10 * 60, 60, 15, 0).status,
  "closed",
);
assert.equal(
  E.assess(A.events[1], "2027-01-14", 10 * 60, 60, 15, 0).status,
  "unknown",
);
const custom = E.applyCustomCatalog(A.venues, [], {
  overrides: { "auction-drouot": { generalHours: "test" } },
  excludedIds: ["auction-rossini"],
});
assert.equal(custom.length, 11);
assert.equal(
  custom.find((v) => v.id === "auction-drouot").generalHours,
  "test",
);
console.log(
  "Case d’aste, esposizioni datate, chiusure e correzioni manuali: OK",
);
