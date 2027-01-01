# Načrt: dodatna preverjanja pull requestov

- **Status:** potrjeno
- **Podlaga:** naloga »Nadaljevanje CI/CD«
- **Veja:** `ci/preverjanja-pr`, iz `main` po združitvi PR #15

## Pregled

| Sklop | Kje | Kdaj se zažene | Obvezno za združitev |
| --- | --- | --- | --- |
| E2E-testi | opravilo `e2e` v `ci-cd.yml` | PR v `main` | da |
| MegaLinter | opravilo `megalinter` v `ci-cd.yml` | PR v `main` | da |
| Pregled konfiguracije agenta | nov `agent-scan.yml` | PR v `main`, ki spremeni konfiguracijo agenta | ne (glej sklop 3) |
| Skladnost s specifikacijami in ADR-ji | nov skill `pregled-skladnosti` | na zahtevo, po združitvi PR-ja | ne |

Koraki obstoječih opravil `lint`, `test`, `build` in `deploy` ostanejo nespremenjeni. Akcije v celotnem cevovodu so pripete na točen commit namesto na oznako, ker oznako lahko lastnik akcije preusmeri (najdba Semgrepa).

Vsako preverjanje objavi en komentar k PR-ju in ga ob ponovnem zagonu posodobi. Dovoljenje `pull-requests: write` dobijo samo opravila, ki komentirajo. Pri PR-jih iz forkov komentarja in skrivnosti ni, rezultat je takrat v povzetku zagona.

## 1. E2E-testi

Nov paket `e2e/` s Playwrightom (`@playwright/test`), da njegova odvisnost ne vpliva na frontend in backend.

**Okolje.** Playwright zažene backend, ki streže tudi zgrajeni frontend (`FRONTEND_DIST_DIR`, `VITE_API_URL=/api`), torej enako kot v produkciji. Baza je ločena in začasna: v CI storitev `postgres:17`, lokalno svoj vsebnik na drugih vratih. `DATABASE_URL` se vedno poda izrecno, da testi ne zadenejo baze iz `backend/.env`.

**Podatki.** Vsak test si ustvari svoje račune in dogodke z enoličnimi imeni, zato testi niso odvisni drug od drugega. Predpripravo, ki ni predmet testa, izvede prek API-ja.

| # | Tok v brskalniku | Končno preverjanje | Zgodba |
| --- | --- | --- | --- |
| 1 | Udeleženec se registrira, odjavi in znova prijavi | seja se ohrani po osvežitvi strani | US-01 |
| 2 | Organizator ustvari osnutek in ga objavi | obiskovalec dogodek najde med objavljenimi, prej pa ne | US-02, US-03 |
| 3 | Udeleženec poišče dogodek s filtrom in se prijavi | po osvežitvi je v »Mojih prijavah« potrjena prijava | US-03, US-04, US-09 |
| 4 | Na polnem dogodku gre drugi udeleženec na čakalno listo, prvi odpove | drugi ima po osvežitvi potrjeno prijavo | US-05, US-07 |
| 5 | Organizator odpre prijave svojega dogodka in jih izvozi | številke na zaslonu in vsebina CSV se ujemajo s prijavami | US-06, US-11 |

**Neuspeh.** `video: 'retain-on-failure'`, brez ponovnih poskusov, ki bi napako prikrili. Videoposnetki se naložijo kot artefakt, komentar pa navede neuspele teste in povezavo do artefakta. GitHub prek API-ja ne omogoča pripenjanja videa neposredno v komentar.

## 2. MegaLinter

`.mega-linter.yml`, različica `javascript`, pripeta na točno izdajo:

```yaml
ENABLE_LINTERS:
  - JAVASCRIPT_ES
  - JSX_ESLINT
  - COPYPASTE_JSCPD
  - REPOSITORY_SEMGREP
  - REPOSITORY_TRIVY
VALIDATE_ALL_CODEBASE: false
```

**Samo spremenjena koda.** `VALIDATE_ALL_CODEBASE: false` deluje pri linterjih, ki dobijo seznam datotek. jscpd, Semgrep in Trivy vedno pregledajo cel projekt, zato:

- ESLint pregleda spremenjene datoteke,
- Semgrep dobi `--baseline-commit` z izhodiščem PR-ja in javi samo nove najdbe,
- jscpd mora primerjati z vso kodo, sicer kopije obstoječe kode ne bi našel; omejuje ga prag,
- Trivy vedno pregleda vse odvisnosti, ker se nove ranljivosti pojavijo tudi brez spremembe kode.

**ESLint.** Uporabijo se obstoječe konfiguracije paketov z dodanima praviloma `complexity` in `no-empty` brez izjeme za `catch`. Neuporabljene spremenljivke in nedosegljivo kodo že pokrivajo priporočena pravila. Meja kompleksnosti je 25, kolikor ima zdaj najzahtevnejša pot v `server.js`. Komponenta `App` ima 93, zato zanjo velja izjema s to vrednostjo: ne sme se povečati, razdelitev komponente pa je ločena naloga.

MegaLinter ESLint vklopi samo, če je konfiguracija v korenu. Zato je dodan `eslint.config.mjs`, ki hkrati preverja skripte v `deploy/`, `.github/` in `.claude/hooks/`. Pred zagonom se namestijo paketi vseh štirih map, ker konfiguracije uporabljajo njihove vtičnike.

**jscpd.** Prag je 3 %, zdaj je podvojenih 2,23 % vrstic. Izločeni so `node_modules`, `dist`, `coverage`, datoteke lock, poročila in dokumentacija.

**Bližnjice agentov.** Lastna pravila v `.semgrep/`, vsako s primerom, ki ga mora zaznati:

1. `catch`, ki napako pogoltne (prazen ali samo s komentarjem),
2. preskočeni ali osamljeni testi (`test.skip`, `it.only`, `describe.only`, `test.todo`),
3. nedokončana implementacija (`throw new Error("Not implemented")`, »TODO«),
4. izklop linterja brez obrazložitve (`eslint-disable`).

**Varnost.** Semgrep uporabi še nabore `p/javascript`, `p/react`, `p/nodejs`, `p/expressjs`, `p/jwt` in `p/owasp-top-ten`. Trivy pade pri ranljivostih stopnje HIGH in CRITICAL, tudi v razvojnih odvisnostih.

`npm audit` zdaj javi kritično ranljivost v backendu (`cross-spawn`) ter dve kritični in eno visoko v frontendu (`cross-spawn`, `vite`, `js-yaml`). Preverjanje bi zato padlo takoj. Odpravi jih `npm audit fix`, spremenita se samo obe datoteki `package-lock.json`.

## 3. Varnostni pregled konfiguracije agenta

Ločen `agent-scan.yml` s filtrom `paths`: `.mcp.json`, `.claude/**`, `AGENTS.md`, `CLAUDE.md`, `mcp-server/**` in sam workflow. Skener dobi konkretni poti `.mcp.json` in `.claude/skills`.

- **Strežniki MCP se ne zaženejo.** Način `--ci` po dokumentaciji zahteva `--dangerously-run-mcp-servers`, česar naloga ne dovoli. Zato se uporabi `scan --json` brez obeh zastavic, o uspehu pa odloči kratka skripta, ki prebere poročilo. Posledica je, da opisi orodij MCP niso pregledani, skilli in konfiguracija pa so.
- **Neuspel pregled ni uspeh.** Če skener ne vrne veljavnega poročila (npr. dnevna omejitev brezplačnega računa - brezplačni račun Snyk ima omejeno število pregledov na dan), opravilo pade z razlago. Izjema je pričakovano sporočilo, da strežnik ni bil zagnan.
- **Prag.** Opravilo pade pri visokih in kritičnih tveganjih (ocena 600 ali več od 1000). Nižja samo izpiše v komentarju. Pade tudi, če v poročilu manjka kateri od skillov.
- `SNYK_TOKEN` je GitHub Secret, različica skenerja je pripeta. Snyku se pošljeta vsebina skillov in konfiguracija MCP.
- Preverjanje ni med obveznimi: workflow, ki ga filter `paths` preskoči, bi kot obvezen za vedno čakal in blokiral združitev.

## 4. Skladnost s specifikacijami in ADR-ji

Dostopa do GitHub Agentic Workflows ni, zato nastane `.claude/skills/pregled-skladnosti/SKILL.md`. Agent:

1. prebere spremembe izbranega združenega PR-ja,
2. izbere ustrezne zgodbe, mapo v `docs/specs/` in veljavne ADR-je,
3. primerja zahteve s kodo in ne spreminja ničesar,
4. vrne kratek povzetek in tabelo odstopanj: mesto v kodi, zahteva ali ADR, predlagani popravek,
5. posebej označi, česar zaradi nejasne ali manjkajoče dokumentacije ni mogoče presoditi.

Issue odpre samo na izrecno zahtevo. Skill preizkusimo na PR #14 (čakalna lista), ki ima podrobno specifikacijo.

## Dokumentacija

Posodobijo se `README.md` (cevovod, datoteke za agenta) in `AGENTS.md` (ukazi za `e2e/`, nova struktura). ADR ni potreben, ker se arhitektura aplikacije ne spremeni.

## Preverjanje

- Pet E2E-testov uspe na začasni lokalni bazi, vsak pa pade, če preverjano vedenje pokvarimo.
- MegaLinter se pred PR-jem požene lokalno v Dockerju. Vsako lastno pravilo zazna svoj primer.
- Na PR-ju z namerno napako preverimo, da preverjanje pade, da nastane video in da je združitev blokirana. Napako nato odstranimo.
- Lint in testi vseh paketov uspejo.

## Kaj naredi oseba

1. Potrdi ta načrt in s tem spremembe zaščitenih delov: `.github/workflows/`, `e2e/package.json` z datoteko lock ter popravek ranljivosti v `package-lock.json` backenda in frontenda.
2. V nastavitvah repozitorija doda skrivnost `SNYK_TOKEN`.
3. Po prvem zagonu med obvezna preverjanja doda `e2e` in `megalinter`, ob tem še `test` za `mcp-server`, ki zdaj ni obvezen.
4. Preizkusi aplikacijo, za katero je prvotno predlagal idejo, in v njenem repozitoriju odpre 5 issues (2 večja, 3 manjše).

## Vrstni red

1. E2E-testi in opravilo `e2e`
2. popravek ranljivosti, nato MegaLinter s pravili
3. pregled konfiguracije agenta
4. skill in njegov preizkus na PR #14
5. dokumentacija, PR in preizkus namerne napake
