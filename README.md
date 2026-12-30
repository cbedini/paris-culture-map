# Paris Culture Map — versione 3 (gallerie e case d’aste)

Sito statico per cercare musei, gallerie, centri d'arte, case d’aste ed esposizioni a Parigi. La versione 3 aggiunge 12 sedi di case d’aste (11 a Parigi e una a Neuilly), cinque esposizioni con date verificate, la vista Case d’aste e un file dedicato alle tue correzioni manuali. Questa versione aggiunge un repertorio di 284 sedi di gallerie parigine geolocalizzate, dopo deduplicazione per nome e posizione (239 con orari settimanali interpretati; 36 con gratuità indicata dall’ufficio del turismo o dalle fonti ufficiali). Interfaccia in italiano, adatta anche agli smartphone. Nessuna chiave API richiesta.

## Come aprirlo

1. Estrai tutti i file dello ZIP nella stessa cartella.
2. Fai doppio clic su `index.html`. I dati locali sono subito utilizzabili.
3. Per la geolocalizzazione e un comportamento più affidabile delle richieste online, pubblicalo mediante HTTPS (ad esempio GitHub Pages). In alternativa, avvialo da una cartella locale con `python3 -m http.server 8000`, poi apri `http://localhost:8000`.

### Pubblicarlo su GitHub Pages

- Crea un repository GitHub (es. `paris-culture-map`).
- Carica **tutti** i file della cartella estratta nella radice del repository, compreso `index.html`.
- Apri Settings → Pages → Build and deployment → Deploy from a branch.
- Scegli branch `main` e cartella `/ (root)`, quindi Save.
- Quando GitHub comunica il completamento, apri l'indirizzo pubblico indicato.

## Funzionamento

1. Scrivi un indirizzo, una stazione o scegli direttamente il punto sulla mappa. Il GPS richiede il tuo consenso.
2. Seleziona un giorno, l'ora di partenza e il tempo libero disponibile.
3. Scegli il raggio, la durata minima della visita, il tema, il tipo di luogo e le condizioni d'ingresso.
4. La lista e la mappa mostrano i risultati. Apri una scheda per consultare i dettagli, le fonti e le indicazioni a piedi.
5. Il pulsante “gallerie nel raggio · mostra tutte” apre tutte le sedi in quella zona, incluse quelle chiuse o con orario sconosciuto. La scheda Gallerie permette di usare ancora i filtri di ricerca.

La modalità "Visitabili nel tempo scelto" calcola il tempo di percorrenza stimato, l'arrivo, l'eventuale attesa fino all'apertura, l'ultimo ingresso se noto e il tempo effettivo disponibile. Non sostituisce un itinerario reale, né include code o ritorno al luogo di partenza. L'orario di riferimento è Europe/Paris indipendentemente dal fuso del dispositivo. Se gli orari sono ignoti, il luogo è escluso da questo filtro ma rimane visibile scegliendo "Tutti (anche da verificare)".

## Dati e fonti

- **OpenStreetMap / Overpass:** recupera elementi `tourism=museum`, `tourism=gallery`, `amenity=arts_centre`, `amenity=gallery`, `amenity=art_gallery`, `shop=art` e `craft=art_gallery` nella finestra geografica parigina. Le coordinate e gli orari sono quelli disponibili nella comunità OSM. Dati ODbL: https://www.openstreetmap.org/copyright
- **IGN / Géoplateforme (Base Adresse Nationale):** geocodifica degli indirizzi di partenza e coordinate del repertorio delle gallerie (https://www.data.gouv.fr/dataservices/api-geoplateforme-geocodage).
- **Nominatim:** geocodifica l'indirizzo inserito, con ricerca circoscritta a Parigi; la ricerca delle principali stazioni e dei luoghi nel catalogo iniziale funziona anche offline. Servizio pubblico da utilizzare a basso volume, con richieste manuali, non con autocomplete automatico.
- **Paris Data / Que faire à Paris ?:** interroga il dataset pubblico per il giorno scelto. Filtra i contenuti culturali potenzialmente espositivi tramite parole chiave e recupera le occorrenze quando disponibili. Fonte e licenza: https://opendata.paris.fr/explore/dataset/que-faire-a-paris-/information/ . Il limite di 600 record per giorno e la classificazione automatica possono ridurre la copertura; la fonte non include tutte le mostre private.
- **Catalogo locale di base:** 32 luoghi e 2 mostre temporanee, con alcune regole tariffarie e orari ufficiali verificati il 30 dicembre 2026.
- **Paris Gallery Map:** 115 sedi di Parigi individuate nelle schede A–Z, con indirizzi, eventuali orari settimanali e sito della galleria. https://parisgallerymap.com/galleries_az .
- **Comité Professionnel des Galeries d’Art (CPGA):** 274 punti della mappa professionale di Parigi; schede di 168 gallerie aggiuntive consultate per indirizzi e orari. https://www.comitedesgaleriesdart.com/galeries/?view=map .
- **Paris je t’aime (ufficio del turismo):** informazioni sull’accesso gratuito di alcune gallerie e scheda della Galerie de l’Instant. https://parisjetaime.com/article/les-galeries-d-art-de-paris-a1031 .
- **Repertorio delle gallerie:** le due directory sono state riunite con geocodifica IGN e deduplicazione; 284 sedi risultanti, 239 con orari abituali. Le fonti individuali sono collegate dalle schede. Si tratta di una fotografia del 30 dicembre 2026, non di feed in tempo reale. Alcune sedi appartengono allo stesso gruppo e non vengono accorpate se si trovano a indirizzi diversi. Non contiene necessariamente tutte le gallerie.  La classificazione per tema identifica il tema prevalente del luogo, non tutte le mostre singole. Le coordinate del catalogo sono indicative. Le schede mostrano le fonti.
- **Paris Musées:** https://parismusees.paris.fr/fr/votre-visite/tarifs . Gratuità per demandeurs d'emploi e particolarità delle collezioni permanenti. Non tutti i musei municipali sono gratuiti per tutti.
- **Louvre:** https://www.louvre.fr/visiter/horaires-tarifs .
- **Petit Palais:** https://www.petitpalais.paris.fr/visiter/preparer-votre-visite .
- **Carnavalet:** https://www.carnavalet.paris.fr/ .
- **MEP:** https://www.mep-fr.org/venir/ .
- **Galerie Perrotin:** https://www.perrotin.com/fr/locations/paris-marais .

## Case d’aste

- Hôtel Drouot, Christie’s, Sotheby’s, Artcurial, PIASA (nuova sede rue de Monceau), Bonhams Cornette de Saint Cyr, Ader (Favart), De Baecque, Rossini, Tajan, Osenat e Aguttes (Neuilly).
- Ogni sede dispone del link al programma ufficiale e della fonte dei suoi dati. Per Drouot: https://drouot.com/fr/expositions ; per Christie’s: https://www.christies.com/en/events/what-is-on-in-paris . Il catalogo è verificato il 30 dicembre 2026; non è un feed in tempo reale.
- Gli orari generali degli uffici non sono usati come orari delle mostre. Le esposizioni con orari ufficiali entrano nel filtro Visitabili. Quelle con sole date compaiono fra gli orari da verificare. L'ingresso libero è attribuito solo quando verificato (Drouot e Sotheby’s).
- La vista Case d’aste mostra anche le sedi con orari ignoti e consente di usare i filtri; il pulsante del conteggio ripristina i filtri per vedere tutte le sedi nel raggio.
- Le date delle mostre sono controllate rispetto al giorno richiesto, non alla data d'asta. A Drouot, Classique il 21 gennaio 2027 11–20 e il 22 gennaio 11–12, sala 6 (https://www.drouot-estimations.com/v/189906-classique). Christie’s: Outremonde 13–17 gennaio e 25 Years of Furniture 14–19 gennaio; orari non specificati nella fonte. Ader: Cadres anciens et modernes (21 gennaio 11–20 e 22 gennaio 11–12 a Drouot); Ordres de chevalerie et décorations (26 gennaio 11–18 e 27 gennaio 10–12 alla Salle Favart).

## Limiti

Non c'è un catalogo unico, completo e in tempo reale di tutte le esposizioni e gallerie. Il sito combina più fonti pubbliche e indica i dati mancanti come tali. Gli orari regolari delle gallerie non garantiscono apertura effettiva, ad esempio in caso di festività, ferie o intervallo tra due mostre. I luoghi segnalati come negozi d’arte da OpenStreetMap sono candidati da verificare, non esposizioni garantite. Le regole relative alla gratuità non sono estratte automaticamente dai siti dei musei: quelle nel catalogo sono da aggiornare a mano, e le informazioni sui singoli eventi devono essere confermate dal loro organizzatore. I luoghi segnalati come gratuiti da OpenStreetMap non hanno necessariamente la stessa certezza di quelli verificati su una pagina ufficiale.

L'orario "visitabile" è una stima condizionale: sono possibili chiusure straordinarie, prenotazioni obbligatorie, periodi tra mostre o festività non codificate. Orari complessi di OpenStreetMap sono marcati come da verificare, anziché interpretati arbitrariamente.

Quando le API non rispondono, il sito ripiega sui dati iniziali (o su cache già presenti nel browser). Se la libreria Leaflet non può essere caricata, si mostra una mappa indicativa senza cartografia. Gli aggiornamenti online richiedono Internet, il rispetto delle politiche dei servizi e la disponibilità CORS delle API. Per un sito pubblico a traffico elevato usare un backend con cache, un fornitore di geocodifica e cartografia con condizioni adeguate e un processo di verifica periodico delle tariffe.

La lingua della prima versione è l'italiano; i titoli francesi provenienti dalle fonti sono conservati.

## Modificare il sito a mano

Leggi **GUIDE-MODIFICHE.md**, con esempi di schede, correzioni per ID,
schema dei dati e istruzioni per aggiungere una fonte. Il codice è formattato
e commentato in italiano nei punti principali. `custom-catalog.js` contiene
le aggiunte e correzioni personali; `config.js` contiene gli endpoint live.
Per rigenerare l'HTML autonomo e lo ZIP: `python3 build.py --out dist`.

## Organizzazione dei file

- `index.html`: struttura dell'interfaccia.
- `styles.css`: grafica responsive.
- `data.js`: catalogo iniziale modificabile, fonti e punti di partenza noti.
- `gallery-catalog.js`: repertorio di gallerie con coordinate, orari regolari, riferimenti individuali e data di aggiornamento. Le directory non sono interrogate automaticamente dal browser: il catalogo va rinnovato periodicamente.
- `auction-catalog.js`: sedi, programmi ufficiali, mostre datate.
- `custom-catalog.js`: correzioni manuali e aggiunte.
- `config.js`: fonti online e impostazioni.
- `engine.js`: ricerca, classificazione, distanza e orari.
- `app.js`: gestione della mappa, filtri, dettagli, API e cache.
- `test-engine.js`: test automatici (richiede Node.js). Esegui `node test-engine.js`.

## Test

La versione 3 aggiunge test sugli orari delle esposizioni pre-asta, chiusure e correzioni manuali, oltre a `node test-ui.js` per la simulazione offline.


Le verifiche sintattiche JavaScript, i test di deduplicazione, filtri di distanza, appuntamenti, gestione degli orari e un test simulato dell’interfaccia offline sono stati eseguiti. Le coordinate del repertorio sono state ottenute con il servizio IGN. La richiesta online di prova a OpenStreetMap/Overpass ha restituito HTTP 503; il catalogo di riserva permette comunque la consultazione delle gallerie. Il rendering in un browser reale non è stato verificato nell’ambiente di preparazione.
