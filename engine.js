/* Motore puro di orari, ricerca e distanza: funziona nel browser e in Node. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.PCM = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  // Convenzione internazionale OSM: Su, Mo, Tu, We, Th, Fr, Sa.
  const days = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];
  const normalize = (s) =>
    String(s || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  const minutes = (s) => {
    const m = String(s).match(/^(\d{1,2}):(\d{2})$/);
    return m ? Number(m[1]) * 60 + Number(m[2]) : NaN;
  };
  const clock = (n) => {
    if (!Number.isFinite(n)) return "—";
    const v = Math.round(n);
    return (
      String(Math.floor(v / 60)).padStart(2, "0") +
      ":" +
      String(v % 60).padStart(2, "0")
    );
  };
  const weekday = (d) => days[new Date(d + "T12:00:00Z").getUTCDay()];
  function dayMatches(rule, day) {
    return rule.split(",").some((r) => {
      const [a, b] = r.trim().split("-");
      if (!days.includes(a)) return false;
      if (!b) return a === day;
      if (!days.includes(b)) return false;
      let i = days.indexOf(a);
      for (let n = 0; n < 7; n++, i = (i + 1) % 7) {
        if (days[i] === day) return true;
        if (days[i] === b) return false;
      }
      return false;
    });
  }
  // Conversione esplicita nel fuso parigino, anche con ora legale.
  function parisParts(value = new Date()) {
    const obj = {};
    for (const p of new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Paris",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date(value)))
      obj[p.type] = p.value;
    return {
      date: obj.year + "-" + obj.month + "-" + obj.day,
      time: obj.hour + ":" + obj.minute,
    };
  }
  function addDays(date, daysToAdd) {
    const d = new Date(date + "T12:00:00Z");
    d.setUTCDate(d.getUTCDate() + daysToAdd);
    return d.toISOString().slice(0, 10);
  }
  // Formula di Haversine in km; cammino approssimato a 4,5 km/h con fattore 1,25.
  function distance(a, b) {
    const r = (x) => (x * Math.PI) / 180,
      dLat = r(b[0] - a[0]),
      dLon = r(b[1] - a[1]);
    const h =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(dLon / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  }
  function walk(km) {
    return Math.ceil(((km * 1.25) / 4.5) * 60);
  }
  function holidaysFixed(date) {
    return [
      "01-01",
      "05-01",
      "05-08",
      "07-14",
      "08-15",
      "11-01",
      "11-11",
      "12-25",
    ].includes(date.slice(5));
  }
  // Interpreta solo le regole OSM gestibili senza ambiguità; altrimenti null.
  function parseOSM(raw) {
    if (!raw) return null;
    const t = String(raw).trim();
    if (t === "24/7")
      return {
        slots: [["Su-Sa", "00:00", "24:00"]],
        raw: t,
        source: "OpenStreetMap",
        osm: true,
      };
    const slots = [];
    const offDays = [];
    let holiday = false;
    for (let part of t.split(";")) {
      part = part.trim();
      if (!part) return null;
      if (part === "PH off") {
        holiday = true;
        continue;
      }
      if (
        /^(Su|Mo|Tu|We|Th|Fr|Sa)(?:[-,](?:Su|Mo|Tu|We|Th|Fr|Sa))* off$/.test(
          part,
        )
      ) {
        offDays.push(part.slice(0, -4));
        continue;
      }
      const m = part.match(
        /^((?:(?:Su|Mo|Tu|We|Th|Fr|Sa)(?:[-,](?:Su|Mo|Tu|We|Th|Fr|Sa))*)?)\s*((?:\d{2}:\d{2}-\d{2}:\d{2})(?:\s*,\s*\d{2}:\d{2}-\d{2}:\d{2})*)$/,
      );
      if (!m) return null;
      for (const interval of m[2].split(",")) {
        const [start, end] = interval.trim().split("-");
        if (
          minutes(start) >= minutes(end) ||
          minutes(end) > 1440 ||
          minutes(start) < 0
        )
          return null;
        slots.push([m[1] || "Su-Sa", start, end]);
      }
    }
    return slots.length
      ? { slots, raw: t, source: "OpenStreetMap", osm: true, holiday, offDays }
      : null;
  }
  // Normalizza le finestre effettive di visita nel fuso Europe/Paris.
  // Chiusure datate hanno priorità, anche in assenza di orari settimanali.
  function windows(item, date) {
    if (item.closures?.some(([a, b]) => a <= date && date <= b))
      return {
        known: true,
        slots: [],
        reason: "Chiusura straordinaria confermata",
      };
    if (
      item.kind === "event" &&
      ((item.from && date < item.from) || (item.to && date > item.to))
    )
      return {
        known: true,
        slots: [],
        reason: "Fuori dalle date della mostra",
      };
    const h = item.hours;
    if (!h)
      return {
        known: false,
        slots: [],
        reason: item.rawHours
          ? "Orario complesso: verifica il sito"
          : item.type === "auction"
            ? "Orari della mostra da verificare"
            : "Orario non verificato",
      };
    if (h.occurrences) {
      const matches = [];
      for (const v of h.occurrences) {
        try {
          const a = parisParts(v[0]),
            b = parisParts(v[1]);
          if (
            a.date === date &&
            b.date === date &&
            minutes(b.time) > minutes(a.time)
          )
            matches.push({
              start: minutes(a.time),
              end: minutes(b.time),
              last: null,
              visitEnd: minutes(b.time),
            });
          else if (a.date <= date && date <= b.date)
            return {
              known: false,
              slots: [],
              reason: "Fasce orarie giornaliere non verificate",
            };
        } catch {}
      }
      return {
        known: matches.length > 0,
        slots: matches,
        reason: matches.length
          ? ""
          : "Orario non verificato per il giorno scelto",
      };
    }
    const md = date.slice(5);
    if (
      (h.closures || []).some(([a, b]) => a <= date && date <= b) ||
      h.closed?.includes(md)
    )
      return { known: true, slots: [], reason: "Chiuso nel giorno scelto" };
    if (h.unknownDays?.includes(weekday(date)))
      return {
        known: false,
        slots: [],
        reason: "Accesso su appuntamento o orario da verificare",
      };
    if (h.directorySchedule && holidaysFixed(date))
      return {
        known: false,
        slots: [],
        reason: "Possibile chiusura festiva: verificare",
      };
    if (h.offDays?.some((rule) => dayMatches(rule, weekday(date))))
      return { known: true, slots: [], reason: "Chiuso nel giorno scelto" };
    if (h.osm && h.holiday && holidaysFixed(date))
      return {
        known: false,
        slots: [],
        reason: "Orario festivo da verificare",
      };
    const slots = [];
    for (const rule of h.slots || []) {
      if (!dayMatches(rule[0], weekday(date))) continue;
      let end = minutes(rule[2]);
      if (h.special?.[md]) end = Math.min(end, minutes(h.special[md]));
      const start = minutes(rule[1]);
      if (end <= start) continue;
      slots.push({
        start,
        end,
        last: h.entry == null ? null : end - h.entry,
        visitEnd: end - (h.evacuation || 0),
      });
    }
    return {
      known: true,
      slots,
      reason: slots.length ? "" : "Chiuso nel giorno scelto",
    };
  }
  // Arrivo = partenza + cammino; disponibilità = intersezione della finestra
  // di visita con il tempo libero. L’ultimo ingresso limita l’accesso.
  function assess(item, date, start, duration, minVisit, walkMinutes) {
    const arrival = start + walkMinutes,
      limit = start + duration,
      ws = windows(item, date);
    if (!ws.known)
      return {
        status: "unknown",
        reason: ws.reason,
        arrival,
        available: 0,
        closing: null,
        last: null,
      };
    let best = null,
      opened = null,
      ended = null;
    for (const s of ws.slots) {
      const began = Math.max(s.start, arrival),
        allowed = s.last ?? s.end,
        available = Math.max(0, Math.min(s.visitEnd, limit) - began);
      const r = {
        arrival,
        visitStart: began,
        available,
        closing: s.end,
        last: s.last,
        start: s.start,
        openAtArrival:
          arrival >= s.start && arrival < s.end && arrival <= allowed,
      };
      if (r.openAtArrival) opened = r;
      if (
        began < allowed &&
        available >= minVisit &&
        (!best || r.available > best.available)
      )
        best = r;
      if (
        !ended ||
        Math.abs(s.end - arrival) < Math.abs(ended.closing - arrival)
      )
        ended = r;
    }
    if (best)
      return {
        ...best,
        status: "possible",
        reason:
          best.visitStart > arrival
            ? "Apre alle " + clock(best.start)
            : "Visitabile nel tempo scelto",
      };
    if (opened)
      return {
        ...opened,
        status: "open",
        reason: "Aperto, ma tempo insufficiente",
      };
    if (ended) {
      if (arrival >= ended.closing)
        return {
          ...ended,
          status: "closed",
          reason:
            "Chiude alle " + clock(ended.closing) + " · arrivo troppo tardi",
        };
      if (ended.last != null && arrival >= ended.last)
        return {
          ...ended,
          status: "closed",
          reason: "Ultimo ingresso alle " + clock(ended.last),
        };
      return {
        ...ended,
        status: "closed",
        reason: "Apre alle " + clock(ended.start),
      };
    }
    return {
      status: "closed",
      reason: ws.reason,
      arrival,
      available: 0,
      closing: null,
      last: null,
    };
  }
  // Classificazione euristica dai titoli o dalla descrizione.
  function classify(text) {
    const n = normalize(text);
    if (/photo|photograph/.test(n)) return "photo";
    if (/architecture|architect|urbanisme/.test(n)) return "architecture";
    if (/design|mode|fashion|decorati|costume|textile/.test(n)) return "design";
    if (
      /histoire|history|archeolog|memoire|civilisation|guerre|patrimoine|juda/.test(
        n,
      )
    )
      return "history";
    if (/science|techniqu|technolog|nature|astrono/.test(n)) return "science";
    if (/contemporain|contemporary|moderne|modern/.test(n)) return "modern";
    if (
      /classiqu|classical|antique|renaissance|impressionnis|beaux arts|peintur|sculptur/.test(
        n,
      )
    )
      return "classical";
    return "other";
  }
  // A name match alone is insufficient: several galleries have independent branches.
  function canonicalVenueName(s) {
    return normalize(s)
      .replace(/\b(galerie|gallery|paris)\b/g, "")
      .replace(/\s+/g, "");
  }
  function addressKey(s) {
    return normalize(s)
      .replace(/\b75\d{3}\b/g, "")
      .replace(/\bparis\b/g, "")
      .replace(/\b(r|rue)\b/g, "rue")
      .replace(/\b(av|avenue)\b/g, "avenue")
      .replace(/\s+/g, " ")
      .trim();
  }
  function sameVenue(a, b) {
    if (!a || !b || a.kind !== b.kind) return false;
    if ((a.type === "auction") !== (b.type === "auction")) return false;
    const an = [a.name, ...(a.aliases || [])].map(canonicalVenueName),
      bn = [b.name, ...(b.aliases || [])].map(canonicalVenueName);
    const matches = an.some(
      (n) =>
        n.length > 1 &&
        bn.some(
          (m) =>
            m === n ||
            (n.length > 7 && m.length > 7 && (n.includes(m) || m.includes(n))),
        ),
    );
    if (!matches) return false;
    const d = distance([a.lat, a.lon], [b.lat, b.lon]);
    const aa = addressKey(a.address),
      bb = addressKey(b.address);
    // Il civico distingue diverse sedi anche nello stesso quartiere.
    const na = aa.match(/^\d+[a-z]?\b/)?.[0],
      nb = bb.match(/^\d+[a-z]?\b/)?.[0];
    if (na && nb && na !== nb) return false;
    return d < 0.12 || (aa && bb && aa === bb && d < 0.3);
  }
  // Deduplicazione per nome e distanza; conserva la fonte più autorevole.
  function mergeVenueCatalog(primary, secondary) {
    const list = primary.map((v) => ({
      ...v,
      directorySources: [...(v.directorySources || [])],
    }));
    for (const p of secondary) {
      const found = list.find((v) => sameVenue(v, p));
      if (!found) {
        list.push({ ...p, directorySources: [...(p.directorySources || [])] });
        continue;
      }
      for (const u of [...(p.directorySources || []), p.sourceUrl].filter(
        Boolean,
      ))
        if (!found.directorySources.includes(u)) found.directorySources.push(u);
      // Gli orari commerciali OSM non provano l’apertura di una mostra pre-asta.
      if (found.type !== "auction" && !found.hours && p.hours)
        found.hours = p.hours;
      if (!found.directoryHours && p.directoryHours)
        found.directoryHours = p.directoryHours;
      if (!found.rawHours && p.rawHours) found.rawHours = p.rawHours;
      if (
        found.type !== "auction" &&
        found.price?.codes?.[0] === "unknown" &&
        p.price?.codes?.[0] !== "unknown"
      )
        found.price = p.price;
      if (!found.address && p.address) found.address = p.address;
      if (!found.sourceUrl && p.sourceUrl) found.sourceUrl = p.sourceUrl;
      if (!found.coordinateSource && p.coordinateSource)
        found.coordinateSource = p.coordinateSource;
      if (found.theme === "other" && p.theme !== "other") found.theme = p.theme;
    }
    return list;
  }
  // Correzioni per ID, applicate anche ai record live. Merge superficiale:
  // se correggi hours o price, fornisci l’intero oggetto.
  function applyCustomCatalog(items, additions = [], settings = {}) {
    const byId = new Map(items.map((item) => [item.id, item]));
    for (const item of additions || []) byId.set(item.id, item);
    const excluded = new Set(settings.excludedIds || []);
    return [...byId.values()]
      .filter((item) => !excluded.has(item.id))
      .map((item) => ({
        ...item,
        ...(settings.overrides?.[item.id] || {}),
        id: item.id,
      }));
  }
  function safeUrl(s) {
    try {
      const u = new URL(String(s));
      return ["https:", "http:"].includes(u.protocol) ? u.href : null;
    } catch {
      return null;
    }
  }
  return {
    normalize,
    minutes,
    clock,
    weekday,
    dayMatches,
    parisParts,
    addDays,
    distance,
    walk,
    parseOSM,
    windows,
    assess,
    classify,
    safeUrl,
    sameVenue,
    mergeVenueCatalog,
    applyCustomCatalog,
  };
});
