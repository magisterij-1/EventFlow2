# EventFlow – navodila za agenta

EventFlow je spletna aplikacija za organizacijo dogodkov in prijave nanje. Frontend je React (Vite), backend Node.js z Expressom, baza PostgreSQL. Uporabniški vmesnik, sporočila API-ja, dokumentacija in commiti so v slovenščini.

## Ukazi

Potreben je Node.js 24. Backend, frontend, `mcp-server/` in `e2e/` so ločeni paketi npm, v korenu ni `package.json`.

| Namen | Backend (v mapi `backend/`) | Frontend (v mapi `frontend/`) |
| --- | --- | --- |
| Namestitev | `npm ci` | `npm ci` |
| Zagon | `npm run dev` (vrata 3000) | `npm run dev` (vrata 5173) |
| Lint | `npm run lint` | `npm run lint` |
| Testi | `npm test` | `npm test` |
| Pokritost | `npm run test:coverage` | `npm run test:coverage` |
| Gradnja | `npm run build` | `npm run build` |

V `mcp-server/` delujejo `npm ci`, `npm run lint`, `npm test` in `npm run test:coverage`, gradnje nima. Strežnik zažene agent sam prek `.mcp.json`.

E2E-testi so v `e2e/` in potrebujejo Docker: `npm ci`, `npm run build:app`, `npm run db:start`, `npm test`, nato `npm run db:stop`. Ob prvi uporabi namesti še brskalnik z `npx playwright install chromium`. Po spremembi frontenda ponovi `npm run build:app`, ker testi uporabljajo zgrajeno različico.

Bazo zaženi v korenu z `docker compose up -d`. Za zagon backenda morata obstajati `.env` in `backend/.env`; pripravi ju uporabnik po [README.md](README.md). Testi backenda, frontenda in strežnika MCP ne potrebujejo ne baze ne datotek `.env`.

## Struktura

- `backend/server.js` – vse poti API-ja, validacija in poizvedbe SQL
- `backend/auth.js` – zgoščevanje gesel in žetoni JWT
- `backend/middleware/auth.js` – `authenticateToken` in `requireRole`
- `backend/db.js` – povezava s PostgreSQL (`pool`)
- `backend/database/schema.sql` – shema baze
- `backend/test/` – testi z `node:test`
- `frontend/src/App.jsx` – vsi pogledi aplikacije, izbira jih stanje `organizerView`
- `frontend/src/auth.js` – seja v `localStorage`
- `frontend/test/` – testi z Vitest in Testing Library
- `mcp-server/` – strežnik MCP, prek katerega agent uporablja API: `server.js` (orodja in vir), `api.js` (prijava in klici)
- `e2e/` – testi uporabniških tokov s Playwrightom na začasni bazi
- `.mega-linter.yml`, `.jscpd.json`, `.semgrep/` – analiza kode ob pull requestu
- `deploy/`, `.github/workflows/` – produkcijska slika in cevovod CI/CD
- `docs/` – dokumentacija

## Dokumentacija: kaj prebrati in kdaj

- **Nova funkcionalnost:** uporabniška zgodba in njeni kriteriji v [docs/05-uporabniske-zgodbe.md](docs/05-uporabniske-zgodbe.md), nato njena mapa v `docs/specs/`, če obstaja.
- **Delo s podatki:** `backend/database/schema.sql`. Zasnovo pojasnjuje [docs/03-podatkovni-model.md](docs/03-podatkovni-model.md); če se razlikujeta, velja `schema.sql`.
- **Sprememba tehnologije, avtentikacije ali arhitekture:** najprej odločitve v [docs/adr/](docs/adr/). Veljajo [0002](docs/adr/0002-postgresql.md), [0004](docs/adr/0004-docker-compose.md), [0005](docs/adr/0005-nodejs-express.md), [0006](docs/adr/0006-lastna-avtentikacija-jwt.md) in [0007](docs/adr/0007-streznik-mcp.md). Spring Boot (0001) in Keycloak (0003) sta nadomeščena.
- **Videz vmesnika:** [docs/06-wireframes.md](docs/06-wireframes.md).
- **Namestitev:** [docs/08-produkcijska-namestitev.md](docs/08-produkcijska-namestitev.md).

`docs/04-arhitektura-in-tehnoloski-sklad.md` in `docs/07-pregled-projekta.md` opisujeta starejše stanje. Ob neskladju veljajo koda in novejši ADR.

## Konvencije

Splošno:
- Imena v kodi so angleška, besedila za uporabnika in komentarji slovenski.
- Sledi slogu datoteke, ki jo urejaš. Backend uporablja CommonJS, dvojne narekovaje in podpičja. Frontend in `mcp-server/` uporabljata module ES, enojne narekovaje in nimata podpičij.
- Ne dodajaj knjižnic, če zadostuje obstoječa koda ali vgrajen modul Node.js.

Backend:
- Poti so pod `/api/`, z množinskimi samostalniki in vezaji (`/api/events/:id/cancel-registration`).
- Zaščitena pot uporablja `authenticateToken` in `requireRole("ORGANIZER")` ali `requireRole("PARTICIPANT")`.
- Organizator dostopa samo do svojih dogodkov. Lastništvo preveri v SQL (`organization_account_id = req.user.id`), za tuj dogodek vrni 404.
- Vrednosti v SQL podajaj samo s parametri (`$1`, `$2`).
- Napake vračaj kot `{ message }` s statusom 400, 401, 403, 404, 409 ali 500. Podrobnosti napake zapiši v dnevnik, ne v odgovor.
- Če sprememba bere in piše povezane podatke, uporabi transakcijo in zaklep `FOR UPDATE`, kot pri prijavi na dogodek.
- Stolpci v bazi in polja iz baze so `snake_case`, polja v zahtevah `camelCase`.

Frontend:
- Naslov API-ja je vedno `API_URL`, žeton se pošlje v glavi `Authorization: Bearer`.
- Vsak klic API-ja ima stanje nalaganja in prikaz napake. Ob nedosegljivem strežniku `fetch` vrže `TypeError` z angleškim besedilom, zato ga zamenjaj s slovenskim (vzorec je `handleExportRegistrations`).
- Elementi morajo imeti dostopno ime (`label`, besedilo gumba), ker jih testi iščejo po vlogi in oznaki.

Strežnik MCP:
- Kliče samo obstoječi API, nikoli baze. Ob spremembi odgovora API-ja preveri še `mcp-server/server.js`.
- Orodje ima opis, shemo `zod` in test. Osebnih podatkov udeležencev ne vrača. Na standardni izhod ne piši, ker je namenjen protokolu.

Git:
- Delaj v ločeni veji (`feat/`, `fix/`, `docs/`, `ci/`), v `main` samo prek pull requesta.
- Sporočilo commita je v slovenščini in v velelniku, npr. »Dodaj izvoz udeležencev«.

## Pred oddajo spremembe

1. Za vsako novo vedenje dodaj test, za popravek napake test, ki jo ponovi.
2. V vsakem paketu, ki si ga spremenil, poženi `npm run lint` in `npm test`. Oba morata uspeti.
3. Če sprememba vpliva na uporabniški tok, poženi še E2E-teste. Nov glavni tok dodaj v `e2e/tests/`.
4. Če kaj ne uspe, popravi vzrok. Testov ne briši, ne preskakuj in ne rahljaj, pravil linterja ne izklapljaj. To velja tudi za pragove in pravila MegaLinterja.
5. Če se je spremenilo vedenje ali zagon, posodobi dokumentacijo.
6. V poročilu navedi, kaj si pognal in kakšen je bil izid.

## Preizkus v brskalniku (MCP)

`.mcp.json` vsebuje strežnik Playwright MCP, ki za delovanje potrebuje nameščen Google Chrome. Z njim po spremembi vmesnika preizkusi spremenjeni tok na lokalni aplikaciji (`http://localhost:5173`). Uporabljaj samo izmišljene testne račune, produkcijske aplikacije ne spreminjaj.

## Uporaba aplikacije (MCP)

Strežnik `eventflow` iz `.mcp.json` ponuja orodja za delo z dogodki, opisana v [mcp-server/README.md](mcp-server/README.md). Dogodek objavi samo, če uporabnik to zahteva. V produkcijski aplikaciji ustvarjaj dogodke samo na izrecno zahtevo uporabnika.

## Samo z izrecno potrditvijo uporabnika

Pred spremembo teh delov vprašaj in počakaj na odgovor:

- `backend/database/schema.sql` (shema baze)
- `.github/workflows/` in `deploy/` (cevovod in produkcija)
- `docker-compose.yml` in datoteke `.env.example` (konfiguracija okolja)
- odvisnosti v `package.json` in `package-lock.json`
- sprejeti zapisi v `docs/adr/` (za novo odločitev dodaj nov ADR)

Commit, push in pull request naredi samo, ko uporabnik to zahteva.

## Varnostne omejitve

Za Claude Code so nastavljene v `.claude/settings.json`, pravila pa veljajo za vsakega agenta:

- **Prepovedano:** branje in spreminjanje `.env` ter zasebnih ključev (`*.pem`, `*.key`, `~/.ssh`), `rm -rf` in rekurzivni `Remove-Item`, `git push --force`, `git reset --hard`, `git clean -f`.
- **Potrebna potrditev:** urejanje delov iz prejšnjega razdelka, `git push` in `docker compose down` (z `-v` izbriše bazo).
- Omejitev ne obhajaj z drugim ukazom ali skripto. Nastavitve prepoznajo samo zapisane vzorce in niso popolna zaščita.

Po urejanju datoteke z orodjem Edit ali Write hook `.claude/hooks/lint-changed.mjs` na njej samodejno požene `eslint --fix` in vrne preostale napake. Sprememb prek ukazne lupine ne zazna. Hook ne nadomesti celotnega linta in testov pred oddajo.
