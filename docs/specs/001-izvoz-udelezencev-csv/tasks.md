# Naloge: izvoz seznama udeležencev v CSV

- **Specifikacija:** [spec.md](spec.md)
- **Načrt:** [plan.md](plan.md)

Naloge se izvajajo po vrsti. Naloga je končana, ko v spremenjenem paketu uspeta `npm run lint` in `npm test`. Takrat se označi z `[x]`.

## Backend

- [x] **N1: Oblikovanje CSV.** Napiši teste v `backend/test/csv.test.js` in nato modul `backend/csv.js` s funkcijo `registrationsToCsv(rows)`.
  - Zajema: glavo, BOM, podpičja in konce vrstic, narekovaje, zaščito pred formulami, slovenske statuse in čas.
  - Kriteriji: 1, 2, 3, 4, 6
- [x] **N2: Pot za izvoz.** Dodaj `GET /api/events/:id/registrations/export` v `backend/server.js` in teste v `backend/test/server.test.js`. Uporabi skilla `nova-api-pot` in `pisanje-testov`.
  - Zajema: uspešen odgovor z glavami ter napake 400, 401, 403, 404 in 500.
  - Kriteriji: 1, 5, 6
  - Odvisno od: N1

## Frontend

- [x] **N3: Gumb in prenos.** V pogled prijav v `frontend/src/App.jsx` dodaj gumb »Izvozi CSV«, prenos datoteke, stanje med izvozom in prikaz napake. Teste dodaj v `frontend/test/App.test.jsx`.
  - Zajema: pravilno zahtevo in ime datoteke, onemogočen gumb med izvozom, napako ob ohranjenem seznamu, skrit gumb brez prijav.
  - Kriteriji: 1, 6, 7
  - Odvisno od: N2

## Zaključek

- [x] **N4: Preizkus v brskalniku.** Na lokalni aplikaciji z izmišljenimi računi prek Playwright MCP preizkusi celoten tok: organizacija, dogodek, prijave z vsemi tremi statusi, izvoz in pregled prenesene datoteke.
  - Kriteriji: 1, 2, 3, 4, 6
  - Odvisno od: N3; potrebuje zagnan Docker Desktop
- [x] **N5: Dokumentacija.** Pri US-11 v `docs/05-uporabniske-zgodbe.md` dodaj povezavo na specifikacijo.
- [x] **N6: Končno preverjanje.** V obeh paketih poženi lint, teste in gradnjo ter preglej celotno spremembo glede na sprejemne kriterije.
  - Odvisno od: N1–N5
