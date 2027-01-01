# Strežnik MCP za EventFlow

Prek tega strežnika lahko kodirni agent (npr. Claude Code) uporablja aplikacijo EventFlow: išče dogodke, jih ustvarja in objavlja ter preverja njihovo zasedenost.

```text
Claude Code → strežnik MCP (lokalni proces) → API backenda → PostgreSQL
```

Strežnik kliče samo obstoječi API in se prijavi z ločenim računom organizacije. Zato agent vidi in spreminja samo dogodke te organizacije. Razlogi za takšno zasnovo so v [ADR 0007](../docs/adr/0007-streznik-mcp.md).

## Zagon

Potrebujemo Node.js 24 in delujoč backend. Lokalni zagon backenda opisuje [glavni README](../README.md#lokalni-zagon-projekta).

1. V mapi `mcp-server` namestimo odvisnosti:

   ```bash
   npm ci
   ```

2. V aplikaciji registriramo **novo organizacijo**, namenjeno samo agentu, npr. »Agent EventFlow«.
3. Datoteko `.env.example` kopiramo v `.env` in vpišemo podatke tega računa. Git datoteko `.env` ignorira.

   | Spremenljivka | Pomen |
   | --- | --- |
   | `EVENTFLOW_API_URL` | naslov API-ja, privzeto `http://localhost:3000/api` |
   | `EVENTFLOW_EMAIL` | e-poštni naslov agentovega računa |
   | `EVENTFLOW_PASSWORD` | geslo agentovega računa |

   Spremenljivke lahko nastavimo tudi v okolju, iz katerega zaženemo agenta. Te imajo prednost pred datoteko `.env`.

4. V korenu projekta zaženemo Claude Code in odobrimo strežnik `eventflow`, ki je že vpisan v [.mcp.json](../.mcp.json). Stanje preverimo z ukazom `/mcp`. Po spremembi datoteke `.env` strežnik tam znova povežemo.

Strežnik zažene agent sam. Ročni zagon z `npm start` je uporaben samo za preverjanje, ali se proces zažene.

Za nameščeno aplikacijo nastavimo `EVENTFLOW_API_URL=https://eventflow-production.onrender.com/api` in uporabimo račun, ustvarjen v njej. Dogodki, ki jih agent tam objavi, so javni.

## Orodja

| Orodje | Vrsta | Argumenti | Rezultat |
| --- | --- | --- | --- |
| `isci_dogodke` | branje | `iskanje`, `kategorija_id`, `datum` (vsi neobvezni) | objavljeni dogodki vseh organizacij |
| `moji_dogodki` | branje | `status` (neobvezen) | dogodki agentove organizacije, tudi osnutki |
| `zasedenost_dogodka` | branje | `dogodek_id` | število prijav po statusih in prosta mesta |
| `ustvari_dogodek` | pisanje | `naslov`, `opis` (neobvezen), `lokacija`, `zacetek`, `konec`, `rok_za_prijavo`, `najvec_udelezencev`, `kategorija_id` | nov osnutek |
| `objavi_dogodek` | pisanje | `dogodek_id` | objavljen dogodek |

- Argumenti se preverijo, preden strežnik pokliče backend. Časi morajo imeti odmik, npr. `2027-03-01T18:00:00+01:00`.
- `zasedenost_dogodka` ne vrne imen in e-naslovov udeležencev.
- Objave ni mogoče razveljaviti, zato naj jo agent izvede samo na zahtevo uporabnika.

## Viri

| Vir | Vsebina |
| --- | --- |
| `eventflow://podatkovni-model` | tabele, statusi, pravila, kategorije in trenutna vsebina `backend/database/schema.sql` |

## Primer uporabe z agentom

> Ustvari delavnico »Uvod v MCP« v Mariboru za 20 ljudi, 15. marca 2027 od 17. do 19. ure, s prijavami do 10. marca opoldne. Objavi jo in preveri, koliko mest je prostih.

Primer je bil izveden s Claude Code na nameščeni aplikaciji. Agent je uporabil vir in štiri orodja:

1. Prebral je vir `eventflow://podatkovni-model` in izbral kategorijo 3 (Izobraževanje).
2. Z `moji_dogodki` je preveril, da takšnega dogodka še ni.
3. Z `ustvari_dogodek` je ustvaril osnutek:

   ```json
   {
     "naslov": "Uvod v MCP",
     "lokacija": "Maribor",
     "zacetek": "2027-03-15T17:00:00+01:00",
     "konec": "2027-03-15T19:00:00+01:00",
     "rok_za_prijavo": "2027-03-10T12:00:00+01:00",
     "najvec_udelezencev": 20,
     "kategorija_id": 3
   }
   ```

4. Z `objavi_dogodek` in `{ "dogodek_id": 3 }` je osnutek objavil.
5. Z `zasedenost_dogodka` in `{ "dogodek_id": 3 }` je preveril prosta mesta:

   ```json
   {
     "dogodek_id": 3,
     "naslov": "Uvod v MCP",
     "status": "PUBLISHED",
     "najvec_udelezencev": 20,
     "potrjene": 0,
     "na_cakalni_listi": 0,
     "odpovedane": 0,
     "prosta_mesta": 20
   }
   ```

### Uporabljeni vir in orodja

Agent je strežnik `eventflow` uporabil petkrat: enkrat vir in štirikrat orodja.

| Vrstni red | Vir ali orodje | Vrsta | Namen |
| --- | --- | --- | --- |
| 1 | `eventflow://podatkovni-model` | vir | ID kategorije »Izobraževanje« in pravila, npr. da je rok za prijavo pred začetkom |
| 2 | `moji_dogodki` | orodje za branje | preveri, da organizacija takega dogodka še nima |
| 3 | `ustvari_dogodek` | orodje za pisanje | ustvari osnutek z ID-jem 3 |
| 4 | `objavi_dogodek` | orodje za pisanje | objavi dogodek 3 |
| 5 | `zasedenost_dogodka` | orodje za branje | preveri prosta mesta: 20 od 20 |

Vir je prebral z orodjem `ReadMcpResourceTool`, ki je vgrajeno v Claude Code. Orodja `isci_dogodke` ni poklical: javni seznam je prebral neposredno iz API-ja s `curl`, čeprav bi lahko uporabil tudi to orodje.

Orodja in vir so definirani v [server.js](server.js).

### Odgovor agenta

> Delavnica »Uvod v MCP« je objavljena v nameščeni aplikaciji in prostih je vseh 20 mest. Prijav in čakalne liste še ni.

## Razvoj

```bash
npm run lint
npm test
```

Testi ne potrebujejo backenda, baze ali datoteke `.env`.
