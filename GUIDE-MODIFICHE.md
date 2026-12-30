# Paris Culture Map — guida per intervenire a mano

## 1. Prima di tutto

Il progetto è un sito statico in JavaScript, HTML e CSS, senza framework,
senza chiavi API e senza npm in produzione. Per intervenire, estrai lo ZIP
e modifica i singoli file con il tuo editor. Mantieni i nomi dei file e la
codifica UTF-8. Il file HTML autonomo è invece il risultato della compilazione:
non è il formato più comodo per lavorare.

## 2. File da modificare

| File | Contenuto |
|---|---|
| `custom-catalog.js` | Le tue aggiunte, correzioni ed esclusioni. Prima scelta. |
| `auction-catalog.js` | Sedi e mostre delle case d'aste; link ai calendari. |
| `data.js` | Musei, centri d'arte, tariffe, stazioni e punti di riferimento. |
| `gallery-catalog.js` | Repertorio delle gallerie, organizzato per scheda. |
| `config.js` | Endpoint, limiti e cache delle fonti online. |
| `engine.js` | Funzioni pure di distanza, orari, deduplicazione e classificazione. |
| `app.js` | Controller UI, filtri, mappa, adattatori API e cache. |
| `index.html`, `styles.css` | Interfaccia e aspetto. |
| `test-engine.js`, `test-ui.js` | Test automatici del motore e simulazione DOM offline. |
| `build.py` | Rigenera HTML autonomo e ZIP. |

## 3. Aggiungere una galleria

In `custom-catalog.js`, inserisci il seguente oggetto all'interno di
`venues: [ ... ]`, con l'ID univoco. Questo è un esempio fittizio: sostituisci
ogni valore con dati reali verificati.

```js
{
  id: "mia-galleria-01",
  kind: "venue",
  name: "Nome della galleria",
  type: "gallery",
  theme: "modern",
  address: "Indirizzo reale",
  lat: 48.86,  // sostituire con coordinate verificate
  lon: 2.35,
  website: "https://example.com",
  source: "Verifica personale",
  sourceUrl: "https://example.com",
  price: {
    codes: ["free"], // solo se confermato
    note: "Ingresso gratuito secondo il sito",
    source: "https://example.com",
    checked: "2026-12-30"
  },
  hours: {
    slots: [["Tu-Sa", "11:00", "19:00"]],
    source: "https://example.com",
    directorySchedule: true
  }
}
```

Per trovare coordinate senza chiave si può usare l'endpoint IGN configurato
in `config.js`, con i parametri `q=indirizzo` e `limit=1`.
La risposta GeoJSON ha ordine **longitudine, latitudine**, mentre le schede
usano campi separati `lat`, `lon`. Verifica il punteggio e il civico.

## 4. Aggiungere una mostra di una casa d'aste

In `events: [ ... ]`, usa una scheda con `kind: "event"` e `type: "auction"`.
Esempio fittizio (non incluso nei risultati):

```js
{
  id: "esempio-expo-20270121",
  kind: "event",
  type: "auction",
  preview: true, // mostra pre-asta; false per una normale mostra culturale
  name: "Titolo della mostra",
  venue: "Nome della casa d’aste",
  theme: "classical",
  lat: 48.873092, lon: 2.340389,
  address: "9 rue Drouot 75009 Paris",
  from: "2027-01-21", to: "2027-01-22",
  hours: {
    // Solo fasce orarie annunciate per l’ESPOSIZIONE, non per la vendita.
    occurrences: [
      ["2027-01-21T11:00:00+01:00", "2027-01-21T20:00:00+01:00"],
      ["2027-01-22T11:00:00+01:00", "2027-01-22T12:00:00+01:00"]
    ],
    source: "https://example.com/mostra"
  },
  price: { codes: ["unknown"], note: "Da verificare" },
  website: "https://example.com/mostra",
  calendarUrl: "https://example.com/calendario",
  source: "Calendario ufficiale",
  sourceUrl: "https://example.com/mostra"
}
```

Se conosci soltanto le date, usa `hours: null`: la mostra appare con il
filtro Tutti (anche da verificare), ma non viene dichiarata visitabile.
Usa offset +01:00 in inverno e +02:00 durante l'ora legale, oppure UTC (Z).
Ogni intervallo deve iniziare e terminare nello stesso giorno parigino.
Non ricavare mai gli orari delle mostre dall'orario d'inizio dell'asta.

## 5. Correzioni per ID, senza toccare i cataloghi

Cerca l'ID della scheda e poi modifica `overrides`:

```js
overrides: {
  "auction-drouot": {
    generalHours: "Orari generali aggiornati: verificare il calendario",
    closures: [["2027-01-01", "2027-01-06"]]
  },
  "pgm-2-1": {
    hours: null,
    price: { codes: ["unknown"], note: "Ingresso da riconfermare" }
  }
},
excludedIds: ["id-da-nascondere"]
```

La fusione è **superficiale**: sostituendo `hours` o `price` devi riportare
tutto l'oggetto, altrimenti perdi i campi precedenti. `excludedIds` vince
sulle aggiunte e sulle correzioni. Gli ID delle schede online sono prefissati
da `osm-` o `agenda-`. Le correzioni sono riapplicate dopo ogni refresh.
Evita di usare lo stesso ID per luoghi o eventi diversi.

## 6. Schema dei dati

- `kind`: `venue` o `event`.
- `type`: `museum`, `gallery`, `arts`, `auction`.
- `theme`: `classical`, `modern`, `photo`, `history`, `design`,
  `architecture`, `science`, `artbrut`, `other`. Facoltativo:
  `themes: ["design", "modern"]` per altri temi.
- `price.codes`: `free` (tutti), `jobfree` (disoccupati gratuiti),
  `jobreduced`, `paid`, `unknown`; possibili più valori; nota e fonte.
- `hours.slots`: elenco di [giorni, apertura, chiusura] in HH:MM,
  con Su, Mo, Tu, We, Th, Fr, Sa; più fasce o giorni separati da virgola.
  `entry: 30` indica ultimo ingresso 30 min prima della chiusura;
  `evacuation: 15` indica uscita dalle sale 15 min prima.
  `closed: ["01-01"]` indica chiusure annuali; `unknownDays: ["Mo"]`
  orario da verificare. `directorySchedule: true` rende ignoti i festivi.
- `closures`: lista di date ISO incluse, anche con orari ignoti.
- `hours.occurrences`: intervalli effettivi di una mostra.
- `from`, `to`: date ISO incluse (solo eventi).
- `generalHours`: testo informativo **non usato nel calcolo di apertura**.
- `calendarUrl`: link all'agenda ufficiale della sede.
- `sourceUrl`, `price.source`, `hours.source`: provenienza dei dati.

## 7. Modificare le fonti e la logica

`config.js` contiene URL, cache, limite dei record dell'agenda e bounding box.
Per aggiungere un nuovo feed JSON, crea in `app.js` un adattatore sul modello
di `getAgenda` / `eventItem`, che restituisca schede nel formato qui sopra;
poi integra i record in `refresh`. Non usare HTML esterno non sanitizzato.
I siti di aste non offrono un unico feed pubblico comune: per ora i loro
programmi sono manuali, non vengono interrogati automaticamente. Per aggiornare
molte mostre in futuro si può sviluppare un processo separato che esporti
un catalogo JSON/JS nel rispetto delle condizioni d'uso delle fonti.

Il flusso è: **cataloghi locali + fonti online → deduplicazione →
correzioni manuali → distanza → valutazione oraria → filtri → lista/mappa**.
Il calcolo dell'ora avviene sempre nel fuso Europe/Paris. Il tempo di cammino
è una stima dalla distanza di Haversine, non da percorsi reali.

## 8. Test e pubblicazione

```bash
node test-engine.js
node test-ui.js
python3 -m http.server 8000
# Apri http://localhost:8000
python3 build.py --out dist
```

I primi due comandi non richiedono npm: per il secondo, il browser è simulato
in Node e le API sono offline. Per un test visuale reale apri index.html in
Chrome o Firefox, prova una data con mostra (21 gennaio 2027, Drouot) e una
con chiusura, poi i filtri. Testa anche con Internet e JavaScript abilitato.

Il build usa solo Python standard e genera `dist/paris-culture-map.html` e
`dist/paris-culture-map.zip`. Il primo incorpora CSS e JS locali ma dipende
ancora online dalla cartografia Leaflet/OSM e dalle API. Lo ZIP contiene i
sorgenti, la guida e i test. Su GitHub Pages pubblica i sorgenti estratti
dallo ZIP, non i file intermedi.
