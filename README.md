# EventFlow

[![CI/CD](https://github.com/magisterij-1/EventFlow2/actions/workflows/ci-cd.yml/badge.svg?branch=main&event=push)](https://github.com/magisterij-1/EventFlow2/actions/workflows/ci-cd.yml)

## Opis projekta

EventFlow je spletna aplikacija, namenjena enostavnejši organizaciji dogodkov ter preglednemu upravljanju dogodkov in prijav udeležencev na enem mestu.

Obiskovalcem omogoča pregledovanje in filtriranje objavljenih dogodkov, registriranim uporabnikom pa prijavo na izbrane dogodke, spremljanje statusa prijave in njeno odpoved. Organizacije lahko prek aplikacije ustvarjajo, objavljajo in upravljajo svoje dogodke ter spremljajo prijave udeležencev.

Če je dogodek že zapolnjen, se lahko novi prijavljeni uvrstijo na čakalni seznam in počakajo na sprostitev prostega mesta. Ko kdo odpove potrjeno prijavo, mesto samodejno dobi prvi na čakalnem seznamu.

## Uporabljene tehnologije

- **Frontend:** React, JavaScript, HTML, CSS
- **Backend:** Node.js, Express
- **Podatkovna baza:** PostgreSQL
- **Avtentikacija:** lastna prijava v Expressu z žetoni JWT in gesli, zgoščenimi s scrypt ([ADR 0006](docs/adr/0006-lastna-avtentikacija-jwt.md))
- **Komunikacija:** REST API
- **Razvojno okolje:** Docker, Docker Compose

## Dokumentacija

Projektna dokumentacija je na voljo v mapi [docs/](docs/).

- [Zasnova rešitve](docs/01-zasnova-resitve.md)
- [Funkcionalnosti in obseg](docs/02-funkcionalnosti-in-obseg.md)
- [Podatkovni model](docs/03-podatkovni-model.md)
- [Arhitektura in tehnološki sklad](docs/04-arhitektura-in-tehnoloski-sklad.md)
- [Uporabniške zgodbe](docs/05-uporabniske-zgodbe.md)
- [Wireframes](docs/06-wireframes.md)
- [Arhitekturne odločitve (ADR)](docs/adr/)

## CI/CD

GitHub Actions zažene cevovod ob pull requestu v `main` in ob pushu na `main`.
Združitev v `main` zahteva uspešen `lint`, teste za frontend in backend ter uspešen `build`.

- **`lint`** preveri kodo frontenda, backenda in strežnika MCP z ESLint.
- **`test`** zažene teste za oba dela aplikacije in strežnik MCP ter objavi poročila o pokritosti.
- **`build`** po uspešnih testih zgradi frontend, backend in produkcijsko Docker sliko ter objavi artefakte.
- **`deploy`** po uspešnih preverjanjih ob pushu na `main` prenese že zgrajeno sliko in jo namesti na Render v okolje `production`.

Nameščena aplikacija je dostopna na [eventflow-production.onrender.com](https://eventflow-production.onrender.com). Prvo nalaganje lahko traja približno minuto, ker Render brezplačno storitev ob neaktivnosti ustavi. Zgodovina namestitev je v [okolju `production`](https://github.com/magisterij-1/EventFlow2/deployments/activity_log?environments_filter=production). Nastavitve so opisane v [navodilih za produkcijsko namestitev](docs/08-produkcijska-namestitev.md).

## Agentno programiranje

Projekt je pripravljen za delo s kodirnim agentom [Claude Code](https://code.claude.com/docs). Agent v repozitoriju najde navodila, postopke, omejitve in dostop do brskalnika.

### Zagon agenta

1. Namestimo Claude Code ([navodila](https://code.claude.com/docs/en/setup)) ali razširitev Claude Code za VS Code in se prijavimo.
2. V mapah `backend`, `frontend` in `mcp-server` izvedemo `npm ci`, da agent lahko zažene lint, teste in strežnik MCP.
3. V korenski mapi projekta zaženemo `claude` ali odpremo Claude Code v VS Code.
4. Ob prvem zagonu odobrimo strežnik MCP `playwright`. Njegovo stanje preverimo z ukazom `/mcp`. Za delovanje potrebuje Google Chrome, žetonov ali gesel pa ne.
5. Če naj agent uporablja tudi EventFlow, pripravimo račun in odobrimo strežnik `eventflow` po navodilih v [mcp-server/README.md](mcp-server/README.md).

Za preizkus v brskalniku mora teči še aplikacija, kot je opisano v [lokalnem zagonu](#lokalni-zagon-projekta).

### Datoteke za agenta

| Datoteka | Namen |
| --- | --- |
| [AGENTS.md](AGENTS.md) | glavna navodila: ukazi, struktura, konvencije, obvezna preverjanja in omejitve |
| [CLAUDE.md](CLAUDE.md) | Claude Code prek nje prebere `AGENTS.md` |
| [.claude/skills/nova-api-pot](.claude/skills/nova-api-pot/SKILL.md) | postopek za novo pot API-ja s predlogo kode |
| [.claude/skills/pisanje-testov](.claude/skills/pisanje-testov/SKILL.md) | konvencije in vzorci za teste |
| [.claude/skills/pisanje-adr](.claude/skills/pisanje-adr/SKILL.md) | postopek in predloga za arhitekturne odločitve |
| [.claude/settings.json](.claude/settings.json) | dovoljeni, pogojni in prepovedani ukazi ter vklop hooka |
| [.claude/hooks/lint-changed.mjs](.claude/hooks/lint-changed.mjs) | po urejanju datoteke zažene ESLint in napake vrne agentu |
| [.mcp.json](.mcp.json) | strežnika MCP: `playwright` za preizkus v brskalniku in `eventflow` za uporabo aplikacije |
| [mcp-server/](mcp-server/README.md) | strežnik MCP, prek katerega agent išče, ustvarja in objavlja dogodke |
| [docs/specs/](docs/specs/) | specifikacija, načrt in naloge za posamezno funkcionalnost |

### Potek dela

Novo funkcionalnost razvijemo v ločeni veji po korakih: specifikacija (`spec.md`), načrt (`plan.md`), ki ga pregleda človek, naloge (`tasks.md`), implementacija s testi in pull request. Prvi primer je [izvoz udeležencev v CSV](docs/specs/001-izvoz-udelezencev-csv/spec.md).

## Lokalni zagon projekta

### 1. Predpogoji

Za lokalni zagon projekta potrebujemo:

- [Node.js](https://nodejs.org/)
- npm
- [Docker Desktop](https://www.docker.com/products/docker-desktop/)

### 2. Kloniranje repozitorija

Repozitorij kloniramo in se premaknemo v projektno mapo:

```bash
git clone https://github.com/nejakasman/EventFlow.git
cd EventFlow
```

### 3. Nastavitev okolja

Projekt uporablja dve datoteki z okoljskimi spremenljivkami.

V korenski mapi projekta se nahaja `.env.example`, iz katere ustvarimo `.env`:

```bash
cp .env.example .env
```

V datoteki nastavimo ime, uporabnika in geslo podatkovne baze PostgreSQL.

V mapi `backend` se nahaja še druga datoteka `.env.example`, iz katere ustvarimo backendovo `.env`:

```bash
cd backend
cp .env.example .env
```

V njej nastavimo:

- `DATABASE_URL` – povezovalni URL baze z enakimi podatki kot v korenski `.env`,
- `JWT_SECRET` – naključno skrivnost z vsaj 32 znaki, s katero backend podpisuje prijavne žetone. Ustvarimo jo z ukazom:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Datoteki `.env` vsebujeta občutljive podatke in se ne shranjujeta v Git repozitorij.

### 4. Zagon podatkovne baze

Vrnemo se v korensko mapo projekta:

```bash
cd ..
```

Zaženemo Docker Desktop in nato v korenski mapi projekta izvedemo:

```bash
docker compose up -d
```

Ukaz zažene podatkovno bazo **PostgreSQL** za aplikacijo EventFlow. Stanje preverimo z ukazom `docker compose ps`.

Nato ustvarimo tabele in privzete kategorije:

```bash
docker compose exec -T postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < backend/database/schema.sql
```

V PowerShellu uporabimo:

```powershell
Get-Content backend/database/schema.sql -Encoding utf8 | docker compose exec -T postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
```

Ukaz lahko varno izvedemo večkrat, saj ustvari samo manjkajoče tabele in kategorije.

> Če imamo še bazo iz različice s Keycloakom (stolpci `keycloak_id`), jo najprej izbrišemo z `docker compose down -v` in nato ponovimo oba ukaza. Računov iz Keycloaka ni mogoče prenesti, zato se uporabniki registrirajo znova.

Uporabniški računi se ustvarijo z registracijo v aplikaciji. Udeleženec izbere **Registracija → Udeleženec**, organizacija pa **Registracija → Organizacija**.

### 5. Zagon backenda

V terminalu se premaknemo v mapo `backend`:

```bash
cd backend
```

Namestimo potrebne pakete:

```bash
npm install
```

Zaženemo backend:

```bash
npm run dev
```

Backend je dostopen na naslovu:

[http://localhost:3000](http://localhost:3000)

### 6. Zagon frontenda

V novem terminalu se premaknemo v mapo `frontend`:

```bash
cd frontend
```

Namestimo potrebne pakete:

```bash
npm install
```

Zaženemo frontend:

```bash
npm run dev
```

React aplikacija je dostopna na naslovu:

[http://localhost:5173](http://localhost:5173)

### 7. Ustavitev Docker storitev

Za ustavitev Docker storitev v korenski mapi projekta uporabimo:

```bash
docker compose down
```

Podatki v Docker volumnih se pri tem ohranijo.