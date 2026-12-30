/* Controller dell’interfaccia: collega cataloghi, fonti online,
 * filtri, motore orario e mappa. La logica pura risiede in engine.js.
 * Per modificare i dati senza intervenire qui, usa custom-catalog.js. */
"use strict";
(() => {
  const E = window.PCM,
    D = window.PCM_DATA,
    G = window.PCM_GALLERY_DATA || { venues: [], counts: {} },
    A = window.PCM_AUCTION_DATA || { venues: [], events: [] },
    C = window.PCM_CUSTOM || {},
    CFG = window.PCM_CONFIG,
    $ = (id) => document.getElementById(id);
  // Ordine: catalogo manuale ufficiale, repertorio gallerie, sedi d’asta,
  // poi correzioni dell’utente. Gli aggiornamenti online non le annullano.
  const baseVenues = E.applyCustomCatalog(
    E.mergeVenueCatalog(E.mergeVenueCatalog(D.venues, G.venues), A.venues),
    C.venues,
    C,
  );
  const baseEvents = E.applyCustomCatalog(
    [...D.events, ...A.events],
    C.events,
    C,
  );
  const themeNames = {
    classical: "Arte classica",
    modern: "Arte moderna e contemporanea",
    photo: "Fotografia",
    history: "Storia e archeologia",
    design: "Moda e design",
    architecture: "Architettura",
    science: "Scienza e tecnica",
    artbrut: "Art brut",
    other: "Tema non classificato",
  };
  const typeNames = {
    museum: "Museo",
    gallery: "Galleria",
    arts: "Spazio culturale",
    auction: "Casa d’aste",
  };
  const priceNames = {
    free: "Gratis per tutti",
    jobfree: "Gratis per disoccupati",
    jobreduced: "Ridotto per disoccupati",
    paid: "A pagamento",
    unknown: "Tariffa da verificare",
  };
  const colors = {
    museum: "#af483e",
    gallery: "#466a9b",
    arts: "#ab761d",
    auction: "#87552e",
    event: "#745391",
    origin: "#252d2a",
  };
  // Stato della sessione: origine, cataloghi, vista, richieste asincrone.
  const state = {
    origin: [48.8566, 2.3522],
    originLabel: "Hôtel de Ville, Paris",
    originInput: "Hôtel de Ville, Paris",
    venues: baseVenues.slice(),
    events: baseEvents.slice(),
    view: "all",
    items: [],
    pick: false,
    selected: null,
    osm: "Catalogo iniziale",
    agenda: "Catalogo iniziale",
    request: 0,
    agendaDate: null,
    osmFetched: false,
    loading: false,
  };
  const now = E.parisParts();
  $("date").value = now.date;
  $("time").value = now.time;
  const safe = E.safeUrl;
  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function cleanText(s) {
    const doc = new DOMParser().parseFromString(String(s || ""), "text/html");
    return (doc.body.textContent || "").replace(/\s+/g, " ").trim();
  }
  function inParis(lat, lon) {
    return (
      Number.isFinite(lat) &&
      Number.isFinite(lon) &&
      lat >= 48.79 &&
      lat <= 48.94 &&
      lon >= 2.2 &&
      lon <= 2.5
    );
  }
  function moneyBadge(code) {
    return el("span", "pill " + code, priceNames[code] || priceNames.unknown);
  }
  function link(text, url, cls = "") {
    const u = safe(url);
    if (!u) return null;
    const a = el("a", cls, text);
    a.href = u;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    return a;
  }
  // Cache locale con durata differente per luoghi e agenda.
  function readCache(key, maxAge) {
    try {
      const c = JSON.parse(localStorage.getItem("pcm-v3:" + key));
      return c && Date.now() - c.timestamp < maxAge ? c : null;
    } catch {
      return null;
    }
  }
  function writeCache(key, data) {
    try {
      localStorage.setItem(
        "pcm-v3:" + key,
        JSON.stringify({ timestamp: Date.now(), data }),
      );
    } catch {}
  }
  function formatUpdated(timestamp) {
    return new Date(timestamp).toLocaleString("it-IT", {
      timeZone: "Europe/Paris",
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  }
  async function requestJSON(url, timeout = 14000) {
    const c = new AbortController();
    const timer = setTimeout(() => c.abort(), timeout);
    try {
      const r = await fetch(url, {
        signal: c.signal,
        headers: { Accept: "application/json" },
      });
      if (!r.ok) throw Error("HTTP " + r.status);
      return await r.json();
    } finally {
      clearTimeout(timer);
    }
  }
  function sourceInfo() {
    $("sourceStatus").textContent = state.loading
      ? "Aggiornamento…"
      : state.osm.startsWith("Online") && state.agenda.startsWith("Online")
        ? "Dati online + catalogo"
        : "Dati misti / locali";
    const p = $("sourceDetails");
    p.replaceChildren();
    for (const [name, value] of [
      ["Luoghi OSM", state.osm],
      ["Mostre", state.agenda],
      [
        "Gallerie nel catalogo",
        G.counts.uniqueGallerySites +
          " sedi (di cui " +
          G.counts.withHours +
          " con orari)",
      ],
      [
        "Fonti delle gallerie",
        "Paris Gallery Map + CPGA + Paris je t’aime · fotografia del " +
          G.counts.checked,
      ],
      ["Catalogo musei", D.checked],
      [
        "Case d’aste",
        A.venues.length +
          " sedi · " +
          A.events.length +
          " mostre datate · verificato " +
          A.checked +
          " (calendari ufficiali, non feed in diretta)",
      ],
    ]) {
      const row = el("div");
      row.append(
        el("strong", null, name + ": "),
        document.createTextNode(value),
      );
      p.append(row);
    }
    // Link distinti al calendario di ogni casa; il browser non esegue scraping.
    const title = el("h4", null, "Calendari delle case d’aste");
    p.append(title);
    for (const v of baseVenues.filter((v) => v.type === "auction")) {
      const a = link(v.name + " · calendario ↗", v.calendarUrl, "source-link");
      if (a) p.append(a);
    }
  }
  // Adattatore OpenStreetMap: trasforma i tag in schede uniformi.
  function osmPrice(tags) {
    const fee = String(tags.fee || "").toLowerCase();
    if (fee === "no")
      return {
        codes: ["free"],
        note: "Gratuità indicata su OpenStreetMap, non verificata sul sito ufficiale.",
        source: "https://www.openstreetmap.org/",
      };
    if (fee === "yes")
      return {
        codes: ["paid", "unknown"],
        note: "Ingresso a pagamento indicato su OpenStreetMap; agevolazioni non verificate.",
        source: "https://www.openstreetmap.org/",
      };
    return {
      codes: ["unknown"],
      note: "Tariffe e agevolazioni non verificate.",
    };
  }
  function osmVenue(record) {
    const t = record.tags || {},
      lat = Number(record.lat ?? record.center?.lat),
      lon = Number(record.lon ?? record.center?.lon),
      name = t.name || t["name:fr"];
    if (
      !name ||
      !inParis(lat, lon) ||
      t.disused ||
      t.abandoned ||
      t.closed ||
      t.access === "private"
    )
      return null;
    const website =
      safe(t.website || t["contact:website"] || t.url) ||
      "https://www.openstreetmap.org/" + record.type + "/" + record.id;
    const type =
      t.tourism === "museum"
        ? "museum"
        : t.tourism === "gallery" ||
            t.shop === "art" ||
            ["gallery", "art_gallery"].includes(t.amenity) ||
            t.craft === "art_gallery"
          ? "gallery"
          : "arts";
    return {
      id: "osm-" + record.type + "-" + record.id,
      name,
      kind: "venue",
      type,
      theme: E.classify(
        [name, t.museum, t.subject, t.description, t.artwork_type]
          .filter(Boolean)
          .join(" "),
      ),
      lat,
      lon,
      address: [t["addr:housenumber"], t["addr:street"], t["addr:postcode"]]
        .filter(Boolean)
        .join(" "),
      website,
      price: osmPrice(t),
      hours: E.parseOSM(t.opening_hours),
      rawHours: t.opening_hours || null,
      source: "OpenStreetMap",
      sourceUrl:
        "https://www.openstreetmap.org/" + record.type + "/" + record.id,
      candidate:
        t.shop === "art" &&
        t.tourism !== "gallery" &&
        !["gallery", "art_gallery"].includes(t.amenity),
    };
  }
  function mergeVenues(osm) {
    return E.applyCustomCatalog(E.mergeVenueCatalog(baseVenues, osm), [], C);
  }
  // Endpoint Overpass di riserva; se entrambi falliscono si usa la cache.
  async function getOSM(force) {
    const cached = readCache("osm", CFG.osmCacheHours * 3600000);
    if (cached && !force)
      return {
        data: cached.data,
        status: "Cache OSM · " + formatUpdated(cached.timestamp),
      };
    const q = `[out:json][timeout:25];(nwr["tourism"~"^(museum|gallery)$"](${CFG.osmBounds});nwr["amenity"~"^(arts_centre|gallery|art_gallery)$"](${CFG.osmBounds});nwr["shop"="art"](${CFG.osmBounds});nwr["craft"="art_gallery"](${CFG.osmBounds}););out center tags;`;
    for (const base of CFG.overpassEndpoints) {
      try {
        const res = await requestJSON(
          base + "?data=" + encodeURIComponent(q),
          19000,
        );
        if (!Array.isArray(res.elements) || !res.elements.length)
          throw Error("Dati vuoti");
        const data = res.elements.map(osmVenue).filter(Boolean);
        if (!data.length) throw Error("Dati mancanti");
        writeCache("osm", data);
        return { data, status: "Online · " + data.length + " luoghi OSM" };
      } catch {}
    }
    const stale = readCache("osm", 30 * 86400000);
    return stale
      ? {
          data: stale.data,
          status: "Cache precedente · " + formatUpdated(stale.timestamp),
        }
      : {
          data: [],
          status: "Offline · catalogo iniziale; OSM non raggiungibile",
        };
  }
  // Adattatore Paris Data: converte eventi e date in un unico formato.
  function eventCoords(v) {
    let ll = v.lat_lon;
    if (Array.isArray(ll)) return [Number(ll[0]), Number(ll[1])];
    if (ll && typeof ll === "object") return [Number(ll.lat), Number(ll.lon)];
    if (typeof ll === "string") return ll.split(",").map(Number);
    return [NaN, NaN];
  }
  function eventPrice(v) {
    const type = E.normalize(v.price_type),
      note = cleanText(v.price_detail);
    const source =
      safe(v.url) ||
      "https://opendata.paris.fr/explore/dataset/que-faire-a-paris-/information/";
    if (type === "gratuit")
      return {
        codes: ["free"],
        note:
          note ||
          "Evento gratuito secondo Paris Data. Verificare condizioni e prenotazione.",
        source,
      };
    if (type === "payant")
      return {
        codes: ["paid", "unknown"],
        note:
          (note || "A pagamento secondo Paris Data.") +
          " Agevolazioni per disoccupati da verificare sulla scheda ufficiale.",
        source,
      };
    return {
      codes: ["unknown"],
      note: note || "Tariffa non specificata.",
      source,
    };
  }
  function recordDate(value) {
    if (!value) return null;
    try {
      if (/^\d{4}-\d{2}-\d{2}/.test(String(value)))
        return String(value).slice(0, 10);
      return E.parisParts(value).date;
    } catch {
      return null;
    }
  }
  function eventItem(v) {
    const text = E.normalize(
      [v.title, v.qfap_tags, v.universe_tags, v.univers, v.lead_text]
        .filter(Boolean)
        .join(" "),
    );
    if (
      !/exposition|exhibiti|installation artistique|art contemporain|retrospective|vernissage|galerie|musee/.test(
        text,
      )
    )
      return null;
    const [lat, lon] = eventCoords(v);
    if (!inParis(lat, lon) || !v.title) return null;
    const occur = String(v.occurrences || "")
      .split(";")
      .map((x) => x.split("_"))
      .filter(
        (x) =>
          x.length === 2 &&
          Number.isFinite(Date.parse(x[0])) &&
          Number.isFinite(Date.parse(x[1])),
      );
    const name = String(v.title);
    const type = /galerie/.test(E.normalize(v.address_name))
      ? "gallery"
      : /musee|museum/.test(E.normalize(v.address_name))
        ? "museum"
        : "arts";
    return {
      id: "agenda-" + (v.id || v.event_id || E.normalize(name).slice(0, 40)),
      kind: "event",
      name,
      venue: v.address_name || "",
      type,
      theme: E.classify(
        [v.title, v.qfap_tags, v.universe_tags, v.lead_text].join(" "),
      ),
      lat,
      lon,
      address: [v.address_street, v.address_zipcode].filter(Boolean).join(" "),
      website: safe(v.url || v.contact_url),
      description: cleanText(v.lead_text || v.description).slice(0, 550),
      dateDescription: cleanText(v.date_description).slice(0, 400),
      from: recordDate(v.date_start),
      to: recordDate(v.date_end),
      hours: occur.length
        ? { occurrences: occur, source: "Paris Data · occurrences" }
        : null,
      price: eventPrice(v),
      booking: v.access_type ? cleanText(v.access_type) : "",
      source: "Paris Data · Que faire à Paris ?",
    };
  }
  function mergeEvents(events) {
    const base = baseEvents.slice();
    for (const ev of events) {
      if (
        base.some(
          (v) =>
            E.distance([v.lat, v.lon], [ev.lat, ev.lon]) < 0.15 &&
            (E.normalize(v.name).includes(E.normalize(ev.name)) ||
              E.normalize(ev.name).includes(E.normalize(v.name))),
        )
      )
        continue;
      base.push(ev);
    }
    return E.applyCustomCatalog(base, [], C);
  }
  // Paginazione e cache dell’agenda per la data richiesta.
  async function getAgenda(date, force) {
    const key = "agenda:" + date,
      cached = readCache(key, CFG.agendaCacheHours * 3600000);
    if (cached && !force)
      return {
        data: cached.data,
        status: "Cache Paris Data · " + formatUpdated(cached.timestamp),
      };
    const url = CFG.agendaEndpoint;
    const data = [];
    let total = 0,
      partial = false;
    try {
      for (let offset = 0; offset < CFG.agendaMaxRecords; offset += 100) {
        const params = new URLSearchParams({
          where:
            "date_end >= date'" +
            date +
            "' and date_start <= date'" +
            E.addDays(date, 1) +
            "'",
          limit: "100",
          offset: String(offset),
          order_by: "date_end asc",
        });
        try {
          const response = await requestJSON(url + "?" + params, 12000);
          if (!Array.isArray(response.results))
            throw Error("Risposta non valida");
          total = response.total_count || response.results.length;
          data.push(...response.results.map(eventItem).filter(Boolean));
          if (response.results.length < 100) break;
        } catch (e) {
          if (!offset) throw e;
          partial = true;
          break;
        }
      }
      writeCache(key, data);
      return {
        data,
        status:
          "Online · " +
          data.length +
          " eventi selezionati" +
          (total > CFG.agendaMaxRecords || partial
            ? " (copertura parziale)"
            : ""),
      };
    } catch {
      const stale = readCache(key, 30 * 86400000);
      return stale
        ? {
            data: stale.data,
            status: "Cache precedente · " + formatUpdated(stale.timestamp),
          }
        : { data: [], status: "Offline · mostre ufficiali del catalogo" };
    }
  }
  // Il contatore request impedisce a risposte obsolete di sostituire i risultati.
  async function refresh(force = false, onlyAgenda = false) {
    const date = $("date").value;
    if (!date) return;
    const id = ++state.request;
    state.loading = true;
    if (state.agendaDate !== date) {
      state.events = baseEvents.slice();
      state.agenda = "Aggiornamento per il giorno scelto";
      render();
    }
    $("refresh").disabled = true;
    sourceInfo();
    const osm = onlyAgenda ? Promise.resolve(null) : getOSM(force);
    try {
      const [venues, agenda] = await Promise.all([osm, getAgenda(date, force)]);
      if (id !== state.request) return;
      if (venues) {
        state.venues = mergeVenues(venues.data);
        state.osm = venues.status;
        state.osmFetched = true;
      }
      state.agenda = agenda.status;
      state.events = mergeEvents(agenda.data);
      state.agendaDate = date;
    } finally {
      if (id === state.request) {
        state.loading = false;
        $("refresh").disabled = false;
        sourceInfo();
        render();
      }
    }
  }
  // Origine: prima ricerca locale, poi geocodifica online.
  function nearestPoint(query) {
    const raw = E.normalize(query)
      .replace(/ paris$/, "")
      .replace(/^metro /, "")
      .replace(/^station /, "")
      .trim();
    if (D.landmarks[raw]) return D.landmarks[raw];
    const p = state.venues.find(
      (v) =>
        E.normalize(v.name) === raw ||
        (v.aliases || []).map(E.normalize).includes(raw),
    );
    return p ? [p.lat, p.lon] : null;
  }
  async function geocode(query) {
    const local = nearestPoint(query);
    if (local) return local;
    const coord = query.trim().match(/^(\d+\.\d+)\s*[,;]\s*(\d+\.\d+)$/);
    if (coord) {
      const p = [Number(coord[1]), Number(coord[2])];
      if (inParis(...p)) return p;
      throw Error("Coordinate fuori dall’area di Parigi.");
    }
    // IGN / BAN: geocodifica ufficiale indipendente, senza chiave API.
    try {
      const q = /paris/i.test(query) ? query : query + ", Paris";
      const response = await requestJSON(
        CFG.ignEndpoint +
          "?" +
          new URLSearchParams({ q, limit: "5", index: "address" }),
        8000,
      );
      const candidates = (response.features || []).filter(
        (f) =>
          f.geometry?.type === "Point" &&
          inParis(
            Number(f.geometry.coordinates[1]),
            Number(f.geometry.coordinates[0]),
          ) &&
          (Number(f.properties?.score) || 0) >= 0.65,
      );
      if (candidates.length) {
        const c = candidates[0].geometry.coordinates;
        return [Number(c[1]), Number(c[0])];
      }
    } catch {}
    const params = new URLSearchParams({
      q: /paris/i.test(query) ? query : query + ", Paris, France",
      format: "jsonv2",
      limit: "5",
      countrycodes: "fr",
      viewbox: "2.20,48.94,2.50,48.79",
      bounded: "1",
    });
    const data = await requestJSON(CFG.nominatimEndpoint + "?" + params, 10000);
    const result = data.find((v) => inParis(Number(v.lat), Number(v.lon)));
    if (!result)
      throw Error(
        "Indirizzo non trovato. Prova con una stazione o scegli sulla mappa.",
      );
    return [Number(result.lat), Number(result.lon)];
  }
  let map = null,
    layer = null,
    originMarker = null,
    ring = null,
    markerMap = new Map(),
    fallbackBounds = null;
  function setupMap() {
    if (window.L) {
      try {
        map = L.map("map", { zoomControl: true }).setView(state.origin, 13);
	  L.tileLayer(CFG.tileUrl, {
	      maxZoom: 19,

	      // Identifica il sito che richiede le immagini
	      referrerPolicy: "strict-origin-when-cross-origin",

	      // Limita le richieste durante gli spostamenti
	      updateWhenIdle: true,
	      updateWhenZooming: false,

	      // Attribuzione obbligatoria
	      attribution:
              '© <a href="https://www.openstreetmap.org/copyright">' +
		  'OpenStreetMap</a> contributors'

	  }).addTo(map);
        layer = L.layerGroup().addTo(map);
        map.on("click", (e) => {
          if (state.pick)
            setOrigin([e.latlng.lat, e.latlng.lng], "Punto sulla mappa", true);
        });
        return;
      } catch {}
    }
    $("map").hidden = true;
    $("mapFallback").hidden = false;
    $("mapFallback").addEventListener("click", (ev) => {
      if (!state.pick || !fallbackBounds) return;
      const r = $("mapFallback").getBoundingClientRect();
      const [south, west, north, east] = fallbackBounds;
      setOrigin(
        [
          north - ((ev.clientY - r.top) / r.height) * (north - south),
          west + ((ev.clientX - r.left) / r.width) * (east - west),
        ],
        "Punto sulla mappa",
        true,
      );
    });
  }
  function setOrigin(coords, label, fromMap = false) {
    if (!inParis(...coords)) {
      showFeedback("Scegli un punto nell’area di Parigi.");
      return;
    }
    state.origin = coords;
    state.originLabel = label;
    state.originInput = label;
    $("location").value = label;
    state.pick = false;
    $("pick").classList.remove("active");
    $("pick").textContent = "⌖ Scegli sulla mappa";
    if (map) map.setView(coords, 14);
    render();
    if (fromMap) showFeedback("Punto di partenza aggiornato.");
  }
  function showFeedback(text) {
    $("searchFeedback").textContent = text;
  }
  // Pipeline: vista → date → distanza / tempo → filtri → ordinamento.
  function filterResults() {
    const date = $("date").value,
      time = E.minutes($("time").value),
      duration = Number($("duration").value),
      radius = Number($("radius").value),
      minimum = Number($("minimum").value),
      theme = $("theme").value,
      type = $("type").value,
      price = $("price").value,
      open = $("open").value;
    if (!date || !Number.isFinite(time)) return [];
    const all =
      state.view === "venues"
        ? state.venues
        : state.view === "galleries"
          ? state.venues.filter((p) => p.type === "gallery")
          : state.view === "events"
            ? state.events
            : state.view === "auctions"
              ? [...state.venues, ...state.events].filter(
                  (p) => p.type === "auction",
                )
              : [...state.venues, ...state.events];
    let items = all
      .filter(
        (p) =>
          p.kind !== "event" ||
          ((!p.from || p.from <= date) && (!p.to || date <= p.to)),
      )
      .map((p) => {
        const km = E.distance(state.origin, [p.lat, p.lon]),
          walking = E.walk(km);
        return {
          ...p,
          km,
          walking,
          assessment: E.assess(p, date, time, duration, minimum, walking),
        };
      })
      .filter(
        (p) =>
          p.km <= radius &&
          (theme === "all" || p.theme === theme || p.themes?.includes(theme)) &&
          (type === "all" || p.type === type) &&
          (price === "all" ||
            (price === "affordable"
              ? p.price.codes.some((c) =>
                  ["free", "jobfree", "jobreduced"].includes(c),
                )
              : p.price.codes.includes(price))) &&
          (open === "all" ||
            (open === "possible" && p.assessment.status === "possible") ||
            (open === "open" && p.assessment.openAtArrival) ||
            (open === "unknown" && p.assessment.status === "unknown")),
      );
    const order = $("sort").value;
    items.sort((a, b) => {
      if (order === "name") return a.name.localeCompare(b.name, "fr");
      if (order === "time")
        return b.assessment.available - a.assessment.available || a.km - b.km;
      if (order === "closing")
        return (
          (a.assessment.closing ?? Infinity) -
            (b.assessment.closing ?? Infinity) || a.km - b.km
        );
      return a.km - b.km;
    });
    return items;
  }
  function shortHours(p) {
    const a = p.assessment;
    if (a.status === "possible")
      return (
        (a.visitStart > a.arrival
          ? "Apre " + E.clock(a.start) + " · "
          : "Visitabile · ") +
        E.clock(a.closing) +
        " chiusura · " +
        a.available +
        " min disponibili"
      );
    if (a.status === "open")
      return "Aperto · chiude " + E.clock(a.closing) + " · tempo insufficiente";
    return a.reason;
  }
  function classHours(p) {
    return ["possible", "open"].includes(p.assessment.status)
      ? "ok"
      : p.assessment.status === "unknown"
        ? "unknown"
        : "closed";
  }
  function fmtKm(km) {
    return km < 1
      ? Math.round(km * 1000) + " m"
      : km.toFixed(1).replace(".", ",") + " km";
  }
  // Le anteprime delle aste sono eventi, non appuntamenti per acquistare.
  function categoryLabel(p) {
    if (p.kind !== "event") return typeNames[p.type];
    if (p.type === "auction")
      return p.preview ? "Esposizione pre-asta" : "Mostra in casa d’aste";
    return "Mostra";
  }
  function makeCard(p) {
    const b = el(
      "button",
      "result-card" + (state.selected === p.id ? " selected" : ""),
    );
    b.type = "button";
    b.dataset.id = p.id;
    b.setAttribute("aria-label", "Dettagli " + p.name);
    const top = el("div", "card-top");
    top.append(
      el("span", "category", categoryLabel(p) + " · " + themeNames[p.theme]),
      el("span", "distance", fmtKm(p.km) + " · ~" + p.walking + " min"),
    );
    b.append(
      top,
      el("h3", null, p.name),
      el(
        "div",
        "address",
        [p.venue, p.address].filter(Boolean).join(" · ") ||
          "Posizione sulla mappa",
      ),
      el("div", "hours " + classHours(p), shortHours(p)),
    );
    const badges = el("div", "badges");
    for (const code of p.price.codes) badges.append(moneyBadge(code));
    if (p.candidate)
      badges.append(
        el("span", "pill unknown", "Negozio d’arte / accesso da verificare"),
      );
    if (p.hours?.directorySchedule)
      badges.append(el("span", "pill", "Orari abituali"));
    b.append(badges);
    b.addEventListener("click", () => select(p, true));
    return b;
  }
  function render() {
    state.items = filterResults();
    $("radiusValue").textContent = $("radius").value.replace(".", ",") + " km";
    $("count").textContent = state.items.length;
    $("resultTitle").textContent =
      state.view === "events"
        ? "Mostre nei dintorni"
        : state.view === "venues"
          ? "Luoghi nei dintorni"
          : state.view === "galleries"
            ? "Gallerie nei dintorni"
            : state.view === "auctions"
              ? "Case d’aste e mostre"
              : "Nei dintorni";
    const nearby = state.venues.filter(
      (v) =>
        v.type === "gallery" &&
        E.distance(state.origin, [v.lat, v.lon]) <= Number($("radius").value),
    ).length;
    $("galleryCount").textContent =
      nearby + " gallerie nel raggio · mostra tutte ↗";
    const auctionCount = state.venues.filter(
      (v) =>
        v.type === "auction" &&
        E.distance(state.origin, [v.lat, v.lon]) <= Number($("radius").value),
    ).length;
    $("auctionCount").textContent =
      auctionCount + " case d’aste nel raggio · mostra tutte ↗";
    const box = $("results");
    box.replaceChildren();
    if (!state.items.length) {
      const empty = el("div", "empty");
      empty.append(
        el("strong", null, "Nessuna visita trovata"),
        el(
          "p",
          null,
          "Prova a estendere il raggio, cambiare orario oppure visualizzare anche i luoghi con informazioni da verificare.",
        ),
      );
      const b = el("button", null, "Mostra anche gli orari ignoti");
      b.type = "button";
      b.onclick = () => {
        $("open").value = "all";
        render();
      };
      empty.append(b);
      box.append(empty);
    } else for (const item of state.items) box.append(makeCard(item));
    renderMap();
  }
  // Mappa Leaflet; in assenza della libreria usa punti indicativi offline.
  function renderMap() {
    if (map) {
      layer.clearLayers();
      markerMap.clear();
      ring = L.circle(state.origin, {
        radius: Number($("radius").value) * 1000,
        color: "#226b58",
        weight: 1,
        fillColor: "#226b58",
        fillOpacity: 0.055,
        interactive: false,
      }).addTo(layer);
      originMarker = L.circleMarker(state.origin, {
        radius: 9,
        color: "#fff",
        weight: 3,
        fillColor: colors.origin,
        fillOpacity: 1,
      })
        .addTo(layer)
        .bindTooltip("Partenza: " + state.originLabel);
      for (const p of state.items) {
        const m = L.circleMarker([p.lat, p.lon], {
          radius: state.selected === p.id ? 10 : p.kind === "event" ? 7 : 6,
          color: "#fff",
          weight: 2,
          fillColor: colors[p.kind === "event" ? "event" : p.type],
          fillOpacity: 0.94,
        });
        const popup = el("div");
        popup.append(
          el("div", "popup-title", p.name),
          el("div", "popup-info", shortHours(p)),
        );
        const btn = el("button", "popup-detail", "Apri scheda");
        btn.type = "button";
        btn.addEventListener("click", () => showDetail(p));
        popup.append(btn);
        m.bindPopup(popup);
        m.on("click", () => select(p, false));
        m.addTo(layer);
        markerMap.set(p.id, m);
      }
    } else {
      const box = $("fallbackPins");
      box.replaceChildren();
      let south = state.origin[0] - 0.018,
        north = state.origin[0] + 0.018,
        west = state.origin[1] - 0.03,
        east = state.origin[1] + 0.03;
      for (const p of state.items) {
        south = Math.min(south, p.lat - 0.006);
        north = Math.max(north, p.lat + 0.006);
        west = Math.min(west, p.lon - 0.009);
        east = Math.max(east, p.lon + 0.009);
      }
      fallbackBounds = [south, west, north, east];
      for (const p of [
        {
          id: "origin",
          name: "Punto di partenza",
          lat: state.origin[0],
          lon: state.origin[1],
          type: "origin",
        },
        ...state.items,
      ]) {
        const m = el(
          "button",
          "fallback-pin" + (state.selected === p.id ? " selected" : ""),
        );
        m.type = "button";
        m.title = p.name;
        m.setAttribute("aria-label", p.name);
        m.style.left = ((p.lon - west) / (east - west)) * 100 + "%";
        m.style.top = ((north - p.lat) / (north - south)) * 100 + "%";
        m.style.background = colors[p.kind === "event" ? "event" : p.type];
        m.addEventListener("click", (ev) => {
          ev.stopPropagation();
          if (p.id !== "origin") select(p, true);
        });
        box.append(m);
      }
    }
  }
  function select(p, detail) {
    state.selected = p.id;
    for (const card of document.querySelectorAll(".result-card"))
      card.classList.toggle("selected", card.dataset.id === p.id);
    if (map && detail) {
      map.panTo([p.lat, p.lon]);
      markerMap.get(p.id)?.openPopup();
    }
    if (detail) showDetail(p);
  }
  function showDetail(p) {
    const a = p.assessment,
      root = $("detailContent");
    root.replaceChildren();
    root.append(
      el("div", "category", categoryLabel(p) + " · " + themeNames[p.theme]),
      el("h2", null, p.name),
      el("p", null, [p.venue, p.address].filter(Boolean).join(" · ")),
    );
    if (p.kind === "venue" && p.description)
      root.append(el("p", null, p.description));
    if (p.kind === "event") {
      if (p.from || p.to)
        root.append(
          el("p", null, "Date: " + (p.from || "—") + " – " + (p.to || "—")),
        );
      if (p.description) root.append(el("p", null, p.description));
    }
    root.append(
      el("h3", null, "Tempo per la visita"),
      el(
        "p",
        null,
        fmtKm(p.km) +
          " in linea d’aria · circa " +
          p.walking +
          " min a piedi. Arrivo stimato " +
          E.clock(a.arrival) +
          ". " +
          shortHours(p) +
          ".",
      ),
    );
    if (a.closing != null)
      root.append(
        el(
          "p",
          null,
          "Chiusura: " +
            E.clock(a.closing) +
            " · Ultimo ingresso: " +
            (a.last == null ? "non specificato" : E.clock(a.last)) +
            ".",
        ),
      );
    if (p.generalHours)
      root.append(
        el(
          "p",
          null,
          "Orari generali (non garanzia di esposizione): " + p.generalHours,
        ),
      );
    if (p.viewingNote) root.append(el("p", null, p.viewingNote));
    if (p.themes?.length)
      root.append(
        el(
          "p",
          null,
          "Altri temi: " + p.themes.map((t) => themeNames[t] || t).join(", "),
        ),
      );
    const calendar = link(
      "Calendario ufficiale delle esposizioni / vendite ↗",
      p.calendarUrl,
      "source-link",
    );
    if (calendar) root.append(calendar);
    if (p.hours?.note) root.append(el("p", null, p.hours.note));
    if (p.dateDescription) root.append(el("p", null, p.dateDescription));
    if (p.directoryHours)
      root.append(el("p", null, "Orari nel repertorio: " + p.directoryHours));
    if (p.rawHours) root.append(el("p", null, "Orario OSM: " + p.rawHours));
    if (p.hours?.osm)
      root.append(
        el(
          "p",
          null,
          "Orario regolare da OpenStreetMap, chiusure eccezionali non garantite.",
        ),
      );
    const hs = link(
      "Fonte degli orari ↗",
      p.hours?.source === "OpenStreetMap"
        ? p.website
        : p.hours?.source === "Paris Data · occurrences"
          ? p.website
          : p.hours?.source,
    );
    if (hs) root.append(hs);
    root.append(el("h3", null, "Tariffe e agevolazioni"));
    const badges = el("div", "badges");
    for (const c of p.price.codes) badges.append(moneyBadge(c));
    root.append(badges, el("p", null, p.price.note));
    if (p.price.checked)
      root.append(
        el("p", null, "Condizioni verificate il " + p.price.checked + "."),
      );
    const ps = link("Fonte della tariffa ↗", p.price.source);
    if (ps) root.append(ps);
    if (p.booking) root.append(el("p", null, "Accesso: " + p.booking));
    if (p.candidate)
      root.append(
        el(
          "p",
          null,
          "OpenStreetMap segnala un negozio d’arte: può trattarsi di una galleria, ma l’esposizione al pubblico non è confermata.",
        ),
      );
    root.append(
      el("h3", null, "Fonti"),
      el(
        "p",
        null,
        p.source +
          " · Controlla sempre il sito ufficiale per disponibilità reale, prenotazioni e giustificativi.",
      ),
    );
    if (p.coordinateSource)
      root.append(el("p", null, "Posizione: " + p.coordinateSource));
    for (const u of [
      ...new Set([p.sourceUrl, ...(p.directorySources || [])].filter(Boolean)),
    ]) {
      const a = link(
        u.includes("parisgallerymap")
          ? "Scheda Paris Gallery Map ↗"
          : u.includes("comitedesgaleriesdart")
            ? "Scheda CPGA ↗"
            : "Scheda della fonte ↗",
        u,
        "source-link",
      );
      if (a) root.append(a);
    }
    const actions = el("div", "dialog-actions");
    const site = link("Sito / scheda ufficiale ↗", p.website);
    if (site) actions.append(site);
    const dest = [p.lat, p.lon].join(",");
    actions.append(
      link(
        "Indicazioni a piedi ↗",
        "https://www.openstreetmap.org/directions?engine=fossgis_osrm_foot&route=" +
          encodeURIComponent(state.origin.join(",") + ";" + dest),
        "secondary",
      ),
    );
    root.append(actions);
    $("detail").showModal();
  }
  $("closeDetail").onclick = () => $("detail").close();
  $("detail").addEventListener("click", (e) => {
    if (e.target === $("detail")) $("detail").close();
  });
  $("search").addEventListener("click", async () => {
    if (!$("date").value || !$("time").value) {
      showFeedback("Inserisci giorno e ora.");
      return;
    }
    const query = $("location").value.trim();
    if (!query) {
      showFeedback("Inserisci un luogo, una stazione o usa la mappa.");
      return;
    }
    const btn = $("search");
    btn.disabled = true;
    btn.textContent = "Ricerca…";
    try {
      if (query !== state.originInput) {
        showFeedback("Cerco il punto di partenza…");
        const coords = await geocode(query);
        setOrigin(coords, query);
      } else render();
      showFeedback(
        "Partenza: " +
          state.originLabel +
          " · " +
          $("date").value +
          " alle " +
          $("time").value +
          " (ora di Parigi).",
      );
      if (state.agendaDate !== $("date").value)
        refresh(false, state.osmFetched);
    } catch (e) {
      showFeedback(
        "Ricerca indirizzo non riuscita. " +
          (e.message || "Riprova o scegli sulla mappa."),
      );
    } finally {
      btn.disabled = false;
      btn.innerHTML = "Esplora la zona <span>→</span>";
    }
  });
  $("location").addEventListener("keydown", (e) => {
    if (e.key === "Enter") $("search").click();
  });
  $("gps").onclick = () => {
    if (!navigator.geolocation) {
      showFeedback(
        "Geolocalizzazione non disponibile: scegli un punto sulla mappa.",
      );
      return;
    }
    showFeedback("Richiedo il permesso di localizzazione…");
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        setOrigin(
          [pos.coords.latitude, pos.coords.longitude],
          "La mia posizione",
          true,
        ),
      () =>
        showFeedback(
          "Posizione non disponibile. Consenti il GPS o inserisci un indirizzo.",
        ),
      { timeout: 8000, maximumAge: 60000 },
    );
  };
  $("refresh").onclick = () => refresh(true);
  $("pick").onclick = () => {
    state.pick = !state.pick;
    $("pick").classList.toggle("active", state.pick);
    $("pick").textContent = state.pick
      ? "Clicca il punto di partenza"
      : "⌖ Scegli sulla mappa";
    if (state.pick)
      showFeedback("Clicca sulla mappa per impostare il punto di partenza.");
  };
  $("fit").onclick = () => {
    if (map) {
      const pts = [state.origin, ...state.items.map((p) => [p.lat, p.lon])];
      if (pts.length > 1)
        map.fitBounds(L.latLngBounds(pts).pad(0.15), { maxZoom: 16 });
      else map.setView(state.origin, 14);
    } else renderMap();
  };
  // Navigazione tra le viste e collegamento dei controlli ai filtri.
  function setView(view) {
    state.view = view;
    for (const x of document.querySelectorAll("[data-view]"))
      x.classList.toggle("active", x.dataset.view === view);
    render();
  }
  for (const b of document.querySelectorAll("[data-view]"))
    b.onclick = () => {
      if (["galleries", "auctions"].includes(b.dataset.view))
        $("type").value = "all";
      if (b.dataset.view === "auctions") $("open").value = "all";
      setView(b.dataset.view);
    };
  $("galleryCount").onclick = () => {
    for (const id of ["type", "theme", "price", "open"]) $(id).value = "all";
    setView("galleries");
  };
  $("auctionCount").onclick = () => {
    for (const id of ["type", "theme", "price", "open"]) $(id).value = "all";
    setView("auctions");
  };
  for (const id of [
    "theme",
    "type",
    "price",
    "open",
    "sort",
    "minimum",
    "duration",
    "time",
  ])
    $(id).addEventListener("change", render);
  $("radius").addEventListener("input", render);
  $("date").addEventListener("change", () => {
    render();
    if ($("date").value !== state.agendaDate) refresh(false, state.osmFetched);
  });
  $("reset").onclick = () => {
    for (const id of ["type", "theme", "price", "open"]) $(id).value = "all";
    $("radius").value = "3";
    $("minimum").value = "30";
    $("sort").value = "distance";
    render();
  };
  setupMap();
  sourceInfo();
  render();
  refresh(false);
})();
