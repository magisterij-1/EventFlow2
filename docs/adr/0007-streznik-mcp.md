# Lokalni strežnik MCP z računom organizacije

- **Status:** sprejeto
- **Datum:** 1. 1. 2027

## Kontekst in opis problema

Kodirni agent naj aplikacijo EventFlow tudi uporablja, ne le razvija. Za to potrebuje orodja po protokolu MCP, ki kličejo obstoječi API, in svoje poverilnice.

Vprašanje odločitve: **kje naj strežnik MCP teče in kako naj dostopa do EventFlow?**

## Obravnavane možnosti

1. **Lokalni proces (stdio), ki se prijavi z računom organizacije:** agent zažene strežnik na svojem računalniku, ta pa uporabi obstoječo prijavo z JWT.
2. **Lokalni proces s ključem API:** enako, vendar backend dobi nov način avtentikacije.
3. **Strežnik v oblaku (HTTP):** strežnik teče na Renderju, odjemalci se povežejo prek spleta.

## Odločitev in utemeljitev

Izbrana možnost: **1. Lokalni proces z računom organizacije**, ker ne zahteva sprememb backenda in ohrani obstoječe preverjanje vlog ter lastništva dogodkov ([ADR 0006](0006-lastna-avtentikacija-jwt.md)).

- Ključ API bi zahteval spremembo sheme baze ali novo skrivnost v produkciji in dodatno pot za preverjanje pravic.
- Strežnik v oblaku bi moral sam preverjati, kdo ga sme uporabljati, sicer bi lahko vsak pisal v imenu agentovega računa.

Uporabljen je uradni TypeScript SDK v2 (`@modelcontextprotocol/server`), trenutna stabilna različica. Koda je v JavaScriptu kot preostali projekt, zato prevajanje ni potrebno. Argumente preverja `zod`.

## Posledice

- Pozitivno, ker agent vidi in spreminja samo dogodke svoje organizacije.
- Pozitivno, ker isti strežnik deluje z lokalnim in nameščenim backendom, izbere ga `EVENTFLOW_API_URL`.
- Negativno, ker mora vsak razvijalec strežnik namestiti in nastaviti poverilnice na svojem računalniku.
- Negativno, ker sprememba odgovorov API-ja lahko zahteva tudi spremembo strežnika MCP.
- Negativno, ker se dostop agenta prekliče samo z zamenjavo gesla računa ali njegovim izbrisom v bazi, česar aplikacija še ne omogoča v vmesniku.
