# Načrt: izvoz seznama udeležencev v CSV

- **Status:** potrjeno
- **Specifikacija:** [spec.md](spec.md)

## Pristop

CSV pripravi backend, frontend ga samo prenese. Pravila za obliko in varnost datoteke so tako na enem mestu, podatki pa so ob vsakem izvozu sveži (Z4).

```text
klik »Izvozi CSV« → GET /api/events/:id/registrations/export → preverjanje dostopa → SQL → backend/csv.js → prenos datoteke
```

Nove knjižnice, sprememba sheme baze in nov ADR niso potrebni.

## Backend

### Nov modul `backend/csv.js`

Modul nima dostopa do baze in Expressa, zato ga je mogoče testirati samostojno. Izvozi funkcijo `registrationsToCsv(rows)`, ki vrne celotno besedilo datoteke.

- Na začetku je BOM (`\uFEFF`), ločilo je `;`, vrstice se končajo s `\r\n` (Z6).
- Vrednost, ki vsebuje `;`, `"` ali prelom vrstice, je v narekovajih, notranji narekovaji so podvojeni (Z7).
- Vrednost, ki se začne z `=`, `+`, `-`, `@`, tabulatorjem ali `\r`, dobi spredaj opuščaj `'` (Z8).
- Statusi se prevedejo v `Potrjena`, `Čakalni seznam` in `Odpovedana`.
- Datum oblikuje `Intl.DateTimeFormat` s časovnim pasom `Europe/Ljubljana`, ker strežnik v produkciji teče v UTC.

### Nova pot `GET /api/events/:id/registrations/export`

V `backend/server.js`, takoj za potjo `/api/events/:id/registrations`, po skillu `nova-api-pot`.

| Primer | Odgovor |
| --- | --- |
| uspeh | 200, `text/csv; charset=utf-8`, `Content-Disposition: attachment; filename=udelezenci-dogodek-<ID>.csv` |
| brez žetona ali neveljaven žeton | 401 |
| vloga ni `ORGANIZER` | 403 |
| ID ni pozitivno celo število | 400 |
| dogodek ne obstaja ali je tuj | 404 |
| napaka baze | 500 |

Napake so JSON `{ message }` kot pri drugih poteh. Uspešen odgovor ima še `Cache-Control: no-store`, ker vsebuje osebne podatke.

Prva poizvedba preveri lastništvo dogodka, druga prebere ime, priimek, e-pošto, status in čas prijave, razvrščene po `created_at` in nato po `id`. Podatki se samo berejo, zato transakcija ni potrebna.

## Frontend

V `frontend/src/App.jsx`, pogled `eventRegistrations`:

- Gumb »Izvozi CSV« je nad seznamom prijav in se prikaže, ko seznam ni prazen (Z1). Uporabi obstoječi slog gumbov, v `App.css` se po potrebi doda samo razmik.
- Funkcija `handleExportRegistrations` pošlje zahtevo z žetonom v glavi, odgovor prebere kot `blob` in sproži prenos z začasno povezavo. Navadna povezava `<a href>` ne zadošča, ker ne pošlje glave `Authorization`.
- Ime datoteke sestavi iz ID-ja dogodka. Glave `Content-Disposition` frontend pri lokalnem razvoju ne more prebrati, ker je API na drugem izvoru (CORS).
- Novi stanji `isExporting` in `exportError` sta ločeni od stanj seznama, zato ta ob napaki ostane prikazan. Med izvozom je gumb onemogočen in ima napis »Pripravljanje ...«. Ob odprtju drugega dogodka se napaka pobriše.

## Testi

Po skillu `pisanje-testov`.

| Datoteka | Kaj preverja | Kriterij |
| --- | --- | --- |
| `backend/test/csv.test.js` (nova) | glava, BOM in konci vrstic, prevodi statusov | 1, 2 |
| | podpičja, narekovaji, prelomi vrstic | 3 |
| | vrednosti, ki se začnejo kot formula | 4 |
| | slovenski čas pozimi in poleti | 1 |
| | prazen seznam vrne samo glavo | 6 |
| `backend/test/server.test.js` | 200 z glavami in vsebino, poizvedba uporabi ID organizatorja | 1, 5 |
| | 401, 403, 400, 404 in 500 brez podatkov o udeležencih | 5 |
| `frontend/test/App.test.jsx` | klik pošlje pravo zahtevo in prenese datoteko s pravim imenom | 1 |
| | ob napaki je sporočilo prikazano, seznam pa ostane | 7 |
| | gumb je med izvozom onemogočen, brez prijav ga ni | 6, 7 |

Na koncu sledi ročni preizkus celotnega toka v brskalniku prek Playwright MCP na lokalni bazi z izmišljenimi računi.

## Tveganja

- **BOM v testih:** `response.text()` BOM odstrani, zato ga test poti preveri na surovih bajtih.
- **Opuščaj pred formulo:** v datoteki ostane viden kot del vrednosti. To je običajen kompromis zaščite, na navadna imena in e-naslove ne vpliva.
- **Velikost:** datoteka se sestavi v pomnilniku. Za pričakovano število udeležencev to zadostuje.

## Dokumentacija

Po implementaciji se v [05-uporabniske-zgodbe.md](../../05-uporabniske-zgodbe.md) pri US-11 doda povezava na to specifikacijo.
