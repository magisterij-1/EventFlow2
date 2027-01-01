---
name: nova-api-pot
description: Postopek za dodajanje ali spreminjanje poti REST API-ja v backendu EventFlow (Express, backend/server.js). Uporabi ga, kadar naloga zahteva nov endpoint, novo operacijo nad dogodki ali prijavami ali spremembo odgovora obstoječe poti. Ne uporabi ga za spremembe, ki so samo na frontendu.
---

# Nova pot API-ja

## 1. Določi pogodbo

Pred pisanjem kode določi:

- metodo in pot (`/api/<množinski-samostalnik>/:id/<dejanje>`),
- kdo jo sme klicati: javno, `PARTICIPANT` ali `ORGANIZER`,
- vhodne podatke in pravila zanje,
- uspešen odgovor in vse napake s statusi in sporočili.

Če pot potrebuje spremembo `schema.sql` ali novo knjižnico, se ustavi in vprašaj uporabnika.

## 2. Dodaj pot v `backend/server.js`

Postavi jo ob sorodne poti. Express uporabi prvo ujemanje, zato mora biti pot s stalnim delom (`/api/events/my`) pred potjo s parametrom na istem mestu (`/api/events/:id`).

Za pot organizatorja preberi in uporabi ogrodje [ogrodje-poti.js](ogrodje-poti.js) iz mape tega skilla.

Pravila:

- Vrstni red preverjanj: prijava (401), vloga (403), vhod (400), obstoj in lastništvo (404), stanje (409).
- ID uporabnika vzemi iz `req.user.id`, nikoli iz telesa ali naslova zahteve.
- Poizvedba naj vrne samo stolpce, ki jih odgovor potrebuje.
- Če pot spreminja prijave ali preverja prosta mesta, uporabi `pool.connect()`, transakcijo in `FOR UPDATE` na dogodku. Vzorec je pot `/api/events/:id/register`.
- Logiko brez Expressa in baze (oblikovanje, pretvorba) daj v svoj modul v `backend/`, da jo je mogoče testirati samostojno.

## 3. Dodaj teste

Uporabi skill `pisanje-testov`. Pokrij uspešen primer in vsako napako iz pogodbe, vključno z napačno vlogo in tujim dogodkom.

## 4. Preveri

V `backend/` poženi `npm run lint` in `npm test`. Če odgovor uporablja frontend, preveri še njegov klic v `frontend/src/App.jsx`.
