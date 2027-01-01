# Naloge: upravljanje čakalne liste

- **Specifikacija:** [spec.md](spec.md)
- **Načrt:** [plan.md](plan.md)

Naloge se izvajajo po vrsti. Naloga je končana, ko v spremenjenem paketu uspeta `npm run lint` in `npm test`. Takrat se označi z `[x]`.

## Backend

- [x] **N1: Dodelitev mesta ob odpovedi.** V `backend/test/server.test.js` dodaj pomožno funkcijo za transakcije in teste za odpoved, nato v `backend/server.js` funkcijo `promoteFromWaitlist` in njen klic. Uporabi skilla `nova-api-pot` in `pisanje-testov`.
  - Zajema: dodelitev pred `COMMIT`, primere brez dodelitve, več prostih mest, razveljavitev ob napaki ter odgovore 400, 401, 403, 404 in 409.
  - Kriteriji: 1, 2, 4, 5, 6, 7, 9
- [x] **N2: Mesto v vrsti.** Odgovoru `GET /api/registrations/my` dodaj `waitlist_position` in test.
  - Kriteriji: 1, 2, 8, 9
- [x] **N3: Preizkus na pravi bazi.** Na lokalni bazi PostgreSQL z izmišljenimi računi preveri vrstni red, ponovno prijavo, roke, stara prosta mesta ter hkratne odpovedi in prijave.
  - Kriteriji: 1, 2, 3, 4, 5, 7
  - Odvisno od: N1, N2; potrebuje zagnan Docker Desktop

## Frontend

- [x] **N4: Prikaz mesta.** V »Moje prijave« v `frontend/src/App.jsx` dodaj polje »Mesto na čakalnem seznamu« in teste v `frontend/test/App.test.jsx`.
  - Kriterij: 8
  - Odvisno od: N2

## Zaključek

- [x] **N5: Preizkus v brskalniku.** Na lokalni aplikaciji prek Playwright MCP preizkusi tok iz kriterija 1.
  - Kriteriji: 1, 8
  - Odvisno od: N3, N4
- [x] **N6: Navodila za agenta.** V skill `pisanje-testov` dodaj primer testa transakcije.
  - Odvisno od: N1
- [x] **N7: Končno preverjanje.** V obeh paketih poženi lint, teste in gradnjo ter preglej celotno spremembo glede na sprejemne kriterije.
  - Odvisno od: N1–N6
