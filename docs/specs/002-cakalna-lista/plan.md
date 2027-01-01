# Načrt: upravljanje čakalne liste

- **Status:** potrjeno
- **Specifikacija:** [spec.md](spec.md)

## Pristop

Mesta dodeli backend znotraj obstoječe transakcije za odpoved. Mesto v vrsti se ne shranjuje, ampak se ob branju izračuna iz časa prijave. Zato se vrsta po odpovedi ali dodelitvi »premakne« sama in ne more postati neusklajena.

```text
PATCH /api/events/:id/cancel-registration → zaklep dogodka → odpoved → dodelitev prostih mest → COMMIT
GET /api/registrations/my → prijave z izračunanim waitlist_position → »Moje prijave«
```

Novih poti, knjižnic, sprememb sheme baze in novega ADR ni.

## Backend

Vse spremembe so v `backend/server.js`.

### Odpoved: `PATCH /api/events/:id/cancel-registration`

1. Poizvedba, ki zaklene dogodek (`FOR UPDATE`), poleg `id` prebere še `max_participants` in izračunan `can_promote`: dogodek je `PUBLISHED` in `start_date > CURRENT_TIMESTAMP` (Z6).
2. Prijava se odpove kot doslej.
3. Če je bila odpovedana prijava `CONFIRMED` in je `can_promote` resničen, se pokliče nova funkcija `promoteFromWaitlist(client, eventId, maxParticipants)` (Z4, Z8).
4. Sledi `COMMIT`. Napaka v kateremkoli koraku sproži obstoječi `ROLLBACK` in odgovor 500 (Z5).

`promoteFromWaitlist` uporablja isto povezavo `client`, zato je del transakcije:

- prešteje potrjene prijave in izračuna prosta mesta,
- če so prosta, toliko prijavam s čakalne liste nastavi `CONFIRMED`, po vrsti `created_at, id` (Z2, Z7),
- `created_at` pusti nespremenjen, ker pomeni čas prijave.

Prijava in odpoved najprej zakleneta isti dogodek, zato se pri posameznem dogodku izvajata zaporedno. Dodaten zaklep čakajočih prijav ni potreben (Z5).

Oblika odgovora, statusi in sporočila ostanejo enaki. Odgovor vsebuje samo prijavo tistega, ki je odpovedal (Z11).

### Lastne prijave: `GET /api/registrations/my`

Vsaka prijava dobi polje `waitlist_position`: celo število od 1 naprej pri `WAITLISTED`, sicer `null`. Izračuna ga podpoizvedba, ki prešteje čakajoče prijave istega dogodka do vključno te, po `(created_at, id)`. Pogoj za uporabnika ostane samo na zunanji poizvedbi, podatki drugih udeležencev se ne vrnejo (Z9, Z10, Z11).

### Prijava: `POST /api/events/:id/register`

Brez sprememb. Ob polnem dogodku že uvrsti na čakalno listo, ob ponovni prijavi pa nastavi nov `created_at`, zato gre udeleženec na konec vrste (Z1, Z3).

## Frontend

V `frontend/src/App.jsx`, pogled »Moje prijave«:

- Med podrobnosti prijave se pri statusu `WAITLISTED` doda polje »Mesto na čakalnem seznamu« z vrednostjo `waitlist_position`. Uporabi obstoječa razreda, sprememba `App.css` ni potrebna (Z9).
- Nov klic API-ja ni potreben. Seznam se že osveži ob odprtju pogleda in po lastni odpovedi (Z10).

## Testi

Po skillu `pisanje-testov`. Pot za odpoved doslej nima testov, zato se dodajo tudi za njeno obstoječe vedenje. V `server.test.js` nastane pomožna funkcija, ki nadomesti `pool.connect()` in beleži poizvedbe.

| Datoteka | Kaj preverja | Kriterij |
| --- | --- | --- |
| `backend/test/server.test.js` | odpoved potrjene prijave dodeli mesto pred `COMMIT` | 1 |
| | odpoved čakajoče prijave ne dodeli mesta | 2 |
| | `can_promote = false` prepreči dodelitev | 4 |
| | brez prostih mest se nihče ne potrdi; pri dveh prostih se zahtevata dve dodelitvi | 5, 7 |
| | napaka pri dodelitvi: `ROLLBACK`, brez `COMMIT`, 500, povezava sproščena | 6 |
| | odgovor vsebuje samo lastno prijavo | 9 |
| | 401, 403, 400, 404 in 409 pri odpovedi | – |
| | `/api/registrations/my` vrne `waitlist_position` in poizveduje z ID-jem iz žetona | 1, 9 |
| `frontend/test/App.test.jsx` | čakajoča prijava prikaže mesto, potrjena in odpovedana ne | 8 |

### Preizkus na pravi bazi

Testi bazo nadomestijo, zato ne dokažejo, da SQL pravilno razvršča, šteje in zaklepa. To se preveri na lokalni bazi PostgreSQL z izmišljenimi računi:

- kriteriji 1–5 in 7 prek API-ja; iztek roka, začetek dogodka in stara prosta mesta se pripravijo neposredno v lokalni bazi,
- več hkratnih odpovedi in prijav, po katerih število potrjenih ne preseže omejitve (Z5),
- tok iz kriterija 1 v brskalniku prek Playwright MCP.

## Tveganja

- **Napačna baza pri preizkusu:** agent datotek `.env` ne sme brati, zato ne more sam preveriti, kam kaže `backend/.env`. Pred preizkusom se backendu z okoljskimi spremenljivkami izrecno nastavi lokalna baza iz Dockerja.
- **Zastarel prikaz:** kdor ima »Moje prijave« odprte, spremembo vidi šele, ko pogled znova odpre. Obvestila spadajo v US-10.
- **Hitrost:** podpoizvedba se izvede za vsako čakajočo prijavo uporabnika. Obstoječi indeks `idx_registrations_event` za pričakovano število prijav zadostuje.

## Dokumentacija in navodila za agenta

- Povezava na specifikacijo pri US-07 je že dodana.
- Skill `pisanje-testov` transakcije samo omeni. Doda se primer nadomestitve `pool.connect()`, sprememba pa se pojasni v opisu PR.
