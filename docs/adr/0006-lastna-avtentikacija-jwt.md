# Zamenjava Keycloaka z lastno avtentikacijo z JWT

- **Status:** sprejeto
- **Datum:** 12. 12. 2026
- **Nadomešča:** [ADR 0003 – Izbira Keycloaka za avtentikacijo uporabnikov](0003-keycloak.md)

## Kontekst in opis problema

EventFlow je za registracijo, prijavo in vloge uporabljal Keycloak ([ADR 0003](0003-keycloak.md)). Pri prevzemu projekta je bilo treba vzpostaviti cevovod CI/CD, ki aplikacijo po združitvi v `main` samodejno namesti na javni URL. Job `deploy` je ob pushih na `main` padal, ker produkcijski Keycloak ni bil pripravljen. Lint, testi in build so bili ves čas uspešni.

Keycloak je bil glavna ovira za namestitev, ker:

- **Potrebuje dve dodatni komponenti.** Ob aplikaciji in njeni bazi PostgreSQL je moral v produkciji ves čas teči še Keycloak z lastno bazo PostgreSQL. Za javno dostopno aplikacijo so to štiri komponente namesto dveh.
- **Ima veliko ročnih nastavitev, ki jih repozitorij ne vsebuje.** Realm `EventFlow`, vloge, privzete vloge, odjemalca `eventflow-frontend` in `eventflow-backend`, preusmeritvene naslove, pravice servisnega računa in prijavno temo je bilo treba nastaviti ročno v administracijski konzoli. Ti koraki obsegajo več kot polovico navodil za lokalni zagon. V produkciji jih je treba ponoviti in uskladiti z javnim naslovom aplikacije, ki je znan šele po prvem deployu.
- **Je odvisen od usklajenih URL-jev.** Frontend potrebuje javni URL Keycloaka že ob gradnji, Keycloak pa javni URL aplikacije za preusmeritve. Prvi deploy zato ni mogel uspeti brez ročnega posega med dvema zagonoma cevovoda.
- **Večino zmožnosti ostane neizkoriščenih.** EventFlow uporablja samo prijavo z e-pošto in geslom ter dve vlogi (`PARTICIPANT`, `ORGANIZER`). Enotne prijave (SSO), prijave prek zunanjih računov, dvostopenjske prijave ali zveze z več aplikacijami ne potrebuje. Vloga `ADMIN` je bila v Keycloaku ustvarjena, a je aplikacija ne uporablja.

Prvotna zasnova ([04 – Arhitektura in tehnološki sklad](../04-arhitektura-in-tehnoloski-sklad.md)) je sicer predvidela avtentikacijo z žetoni JWT in zgoščenimi gesli v aplikaciji sami. Keycloak je bil dodan šele z ADR 0003.

Vprašanje odločitve: **kako zagotoviti registracijo, prijavo in vloge, ne da bi produkcijska namestitev potrebovala dodatne storitve in ročne nastavitve?**

## Obravnavane možnosti

1. **Ohraniti Keycloak** in ga ročno pripraviti na Renderju kot dodatno storitev z lastno bazo.
2. **Zunanji upravljani ponudnik identitete** (npr. Auth0, Clerk ali Supabase Auth).
3. **Lastna avtentikacija v Expressu z žetoni JWT:** gesla se zgoščena shranijo v PostgreSQL, backend pa ob prijavi izda podpisan žeton JWT.
4. **Lastna avtentikacija s strežniškimi sejami** (`express-session` in piškotek s sejo, shranjeno v PostgreSQL).

| Merilo | 1. Keycloak | 2. Upravljani ponudnik | 3. Lasten JWT | 4. Seje s piškotki |
| --- | --- | --- | --- | --- |
| Komponente v produkciji | aplikacija, 2 bazi, Keycloak | aplikacija, baza, zunanja storitev | aplikacija, baza | aplikacija, baza |
| Ročne nastavitve zunaj repozitorija | realm, vloge, 2 odjemalca, URL-ji | aplikacija pri ponudniku, URL-ji, ključi | ena skrivnost (`JWT_SECRET`) | ena skrivnost |
| Nove knjižnice | – | SDK ponudnika | nobena (`jose` in `node:crypto` sta že na voljo) | `express-session` in shramba sej |
| Sprememba obstoječih API-poti | – | majhna | majhna (ostaneta `Authorization: Bearer` in `requireRole`) | večja (piškotki, zaščita pred CSRF, CORS) |
| Uporabniški podatki | v Keycloaku | pri zunanjem ponudniku | v bazi EventFlow | v bazi EventFlow |
| Vgrajena ponastavitev gesla in potrditev e-pošte | da | da | ne | ne |

## Odločitev in utemeljitev

Izbrana možnost: **3. Lastna avtentikacija v Expressu z žetoni JWT.**

Utemeljitev:

- **Namestitev potrebuje samo aplikacijo in bazo.** Cevovod namesti eno sliko Docker in ji poda dve skrivnosti (`DATABASE_URL`, `JWT_SECRET`). Vse nastavitve so v repozitoriju ali v skrivnostih okolja `production`. Med zagoni cevovoda ni treba ničesar nastavljati ročno.
- **Obseg ustreza potrebam aplikacije.** Za prijavo z e-pošto in geslom ter dve vlogi zadostuje en endpoint za prijavo, zgoščevanje gesel in preverjanje podpisa žetona.
- **Sprememba kode ostane majhna.** Zaščitene poti še naprej berejo žeton iz glave `Authorization: Bearer` in vloge preverjajo z obstoječim `requireRole`. Frontend že pošilja žeton na enak način.
- **Ne potrebujemo novih knjižnic.** Žetone podpisuje in preverja knjižnica `jose`, ki jo je backend že uporabljal za Keycloakove žetone. Gesla zgošča funkcija `scrypt` iz vgrajenega modula `node:crypto`. Knjižnici `axios` in `keycloak-js` sta odstranjeni.
- **Vrača se k prvotni zasnovi.** Ta pristop je predvidel že dokument 04 (JWT in zgoščena gesla).

Možnosti 1 nismo izbrali, ker ravno ona povzroča, da namestitve ni mogoče izvesti samodejno. Možnost 2 bi Keycloak zamenjala z drugo zunanjo storitvijo. Ta bi spet potrebovala račun, ročno nastavljene preusmeritvene naslove in ključe, uporabniški podatki pa bi bili zunaj aplikacije. Možnost 4 bi bila po varnosti primerljiva, vendar bi zahtevala spremembo vseh klicev API-ja na frontendu (piškotki, zaščita pred CSRF, nastavitve CORS), dodatno knjižnico in tabelo sej.

## Izvedba

- **Podatkovni model.** Nova tabela `accounts` (`id`, `email`, `password_hash`, `role`) hrani prijavne podatke. Tabeli `users` in `organizations` hranita profil in se na račun sklicujeta prek tujega ključa `account_id`. Stolpci `keycloak_id`, `user_keycloak_id` in `organization_keycloak_id` so preimenovani v `account_id`, `user_account_id` in `organization_account_id`.
- **Gesla.** Gesla se zgoščajo s funkcijo `scrypt` (16-bajtna naključna sol, 64-bajtni ključ). Shranijo se v obliki `scrypt$<sol>$<zgoščena vrednost>`. Primerjava uporablja `timingSafeEqual`. Za neobstoječe e-poštne naslove se izvede enaka primerjava z navidezno zgoščeno vrednostjo, zato iz časa odziva ni mogoče ugotoviti, ali račun obstaja.
- **Žetoni.** Backend ob prijavi ali registraciji izda žeton JWT, podpisan z algoritmom HS256 in skrivnostjo `JWT_SECRET` (vsaj 32 znakov). Žeton vsebuje `sub` (ID računa), `role`, `email` in ime ter velja 8 ur. Preverjanje sprejme samo algoritem HS256 in izdajatelja `eventflow`. Brez veljavne skrivnosti se strežnik ne zažene.
- **API.** Dodan je `POST /api/auth/login`. Poti `POST /api/users/register` in `POST /api/organizations/register` račun in profil ustvarita v eni poizvedbi SQL ter takoj vrneta žeton. Pot `POST /api/users/me` je odstranjena, ker se je profil prej prenašal iz Keycloaka.
- **Frontend.** Prijava in registracija udeleženca imata lastna obrazca v aplikaciji. Seja (žeton in osnovni podatki uporabnika) je shranjena v `localStorage` in se ob poteku žetona zavrže.
- **Namestitev.** Keycloak in njegova baza sta odstranjena iz `docker-compose.yml` in iz produkcije. Preizkus slike v jobu `build` na začasni bazi preveri registracijo, zavrnitev napačnega gesla in prijavo. Deploy po namestitvi preveri, da javni endpoint za prijavo deluje.

## Posledice

- Pozitivno, ker produkcija potrebuje samo slikovno storitev in eno bazo PostgreSQL, deploy pa ne zahteva ročnih korakov med zagoni cevovoda.
- Pozitivno, ker lokalni zagon ne potrebuje več nastavitve realma, vlog in odjemalcev v Keycloaku.
- Pozitivno, ker so vsi uporabniški podatki v isti bazi kot dogodki in prijave, registracija pa poteka v eni transakciji. Ob napaki ne ostane delno ustvarjen račun.
- Pozitivno, ker je avtentikacijo mogoče preizkusiti z enotskimi testi in preizkusom slike v cevovodu.
- Negativno, ker smo zdaj sami odgovorni za varno hrambo gesel in skrivnosti `JWT_SECRET`. Če skrivnost uide, je treba ob njeni zamenjavi znova prijaviti vse uporabnike.
- Negativno, ker aplikacija nima ponastavitve pozabljenega gesla in potrditve e-poštnega naslova, ki ju je Keycloak omogočal. Za to bi bila potrebna storitev za pošiljanje e-pošte.
- Negativno, ker izdanega žetona ni mogoče preklicati pred potekom. Odjava izbriše žeton samo v brskalniku, zato je veljavnost omejena na 8 ur.
- Negativno, ker je žeton v `localStorage` dostopen JavaScriptu na strani. Ob ranljivosti XSS bi ga napadalec lahko prebral. React vsebino privzeto ubeži, kar to tveganje zmanjša.
- Negativno, ker endpoint za prijavo še ne omejuje števila poskusov. Pred resno produkcijsko uporabo je treba dodati omejevanje zahtev (npr. `express-rate-limit`).
- Negativno, ker se obstoječi lokalni računi iz Keycloaka ne prenesejo, lokalno bazo pa je treba zaradi preimenovanih stolpcev ustvariti na novo. V produkciji računov še ni bilo, ker prva namestitev ni uspela.
