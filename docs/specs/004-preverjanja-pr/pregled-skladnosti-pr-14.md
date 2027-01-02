# Pregled skladnosti: PR #14 – Dodaj samodejno dodelitev mest s čakalne liste

Preizkus skilla [pregled-skladnosti](../../../.claude/skills/pregled-skladnosti/SKILL.md), 2. 1. 2027. Pregledano je stanje ob združitvi (`26dd66f`).

**Povzetek:** PR uresničuje skoraj vse zahteve specifikacije 002 in je skladen z ADR-ji. Najdeno je eno odstopanje: ob sočasnih prijavah se lahko pozneje uvrščeni udeleženec znajde pred nekom, ki je že na čakalni listi. Ena zahteva je v dokumentaciji zapisana na dva načina.

**Podlaga:** [specifikacija 002](../002-cakalna-lista/spec.md), US-05, US-07 in US-09, ADR [0002](../../adr/0002-postgresql.md), [0005](../../adr/0005-nodejs-express.md) in [0006](../../adr/0006-lastna-avtentikacija-jwt.md)

## Odstopanja

| # | Mesto v kodi | Zahteva ali ADR | Odstopanje | Predlagani popravek |
| --- | --- | --- | --- | --- |
| 1 | `backend/server.js:571` (ponovna prijava) in `:584` (nova prijava, privzeta vrednost iz `schema.sql:85`) | Z1 v specifikaciji 002: nova prijava se uvrsti na **konec** čakalne liste | Čas prijave je `CURRENT_TIMESTAMP`, ki v PostgreSQL pomeni začetek transakcije, ne trenutka uvrstitve. Če se Anina transakcija začne prva, a na vrsto pride za Bojanovo, dobi Ana starejši čas. Bojan, ki je že videl mesto 1, pade na mesto 2. | Pri obeh vpisih `created_at` nastavi na `clock_timestamp()`. Takrat je dogodek že zaklenjen, zato se vrstni red ujema z vrstnim redom uvrščanja. Shema baze ostane enaka. |

Odstopanje 1 je potrjeno z zagonom prek API-ja na začasni bazi. Anini transakciji je bila po začetku dodana zakasnitev 800 ms. V običajni uporabi je časovno okno precej krajše, zato je verjetnost majhna, največja pa je ob množičnih hkratnih prijavah.

PR teh dveh vrstic ni spremenil, je pa vrstni red z njim začel odločati o dodelitvi mesta.

## Ni mogoče presoditi

| Mesto | Kaj je nejasno ali manjka | Kaj je treba pojasniti |
| --- | --- | --- |
| `backend/server.js:645` (`promoteFromWaitlist`) | US-07, kriterij 3, pravi, da sistem prvemu čakajočemu mesto **ponudi**. Specifikacija (Z4) določa, da mu ga **dodeli** brez potrditve, ponudbo pa uvršča zunaj obsega. Koda sledi novejši in podrobnejši specifikaciji. | Ali je samodejna dodelitev končna odločitev? Če je, naj se besedilo kriterija v US-07 uskladi s specifikacijo. |

## Skladno

- **Z2:** razvrščanje po času prijave in nato ID-ju, `server.js:645`; enak vrstni red uporablja izračun mesta pri `:962`.
- **Z3:** ponovna prijava dobi nov čas, `server.js:571` (z omejitvijo iz odstopanja 1).
- **Z4, Z7, Z8:** dodelitev samo ob odpovedi potrjene prijave, zapolnijo se vsa prosta mesta, `server.js:747`; preverjajo testi v `backend/test/server.test.js` in E2E-test čakalne liste.
- **Z5:** odpoved in dodelitev sta v isti transakciji z zaklepom dogodka; test preveri `ROLLBACK` ob napaki.
- **Z6:** pogoj `can_promote`, `server.js:700`, zahteva objavljen dogodek, ki se še ni začel.
- **Z9, Z10:** mesto se prikaže samo pri čakajočih in se ob odprtju pogleda prebere znova; testi v `frontend/test/App.test.jsx`.
- **Z11:** odgovor na odpoved vsebuje samo lastno prijavo; potrjuje test.
- **ADR 0002 in 0005:** poizvedbe s parametri v PostgreSQL in Expressu, brez novih knjižnic in sprememb sheme.
- **ADR 0006:** pot za odpoved zahteva žeton in vlogo `PARTICIPANT`; preverjena sta odgovora 401 in 403.
