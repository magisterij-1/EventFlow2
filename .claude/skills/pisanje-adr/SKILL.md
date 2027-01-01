---
name: pisanje-adr
description: Postopek za zapis arhitekturne odločitve (ADR) v docs/adr projekta EventFlow. Uporabi ga, kadar se izbira ali zamenja tehnologija, knjižnica, način avtentikacije, podatkovni model ali način namestitve ali kadar uporabnik prosi za ADR. Ne uporabi ga za manjše odločitve znotraj ene funkcionalnosti, te sodijo v njen plan.md.
---

# Pisanje ADR-ja

1. Preberi obstoječe zapise v `docs/adr/`. Če odločitev o tem že obstaja, jo novi ADR nadomesti.
2. Ustvari `docs/adr/NNNN-kratko-ime.md` z naslednjo prosto štirimestno številko. Ime je v slovenščini, brez šumnikov in z vezaji.
3. Uporabi slovensko predlogo spodaj. Zgled podrobnejšega zapisa je `docs/adr/0006-lastna-avtentikacija-jwt.md`.
4. Navedi vsaj dve resnični možnosti in vsaj eno negativno posledico izbrane.
5. Utemeljitev naj izhaja iz potreb projekta. Če razloga ne poznaš, vprašaj uporabnika in si ga ne izmišljuj.
6. Status je `predlagano`, dokler odločitve ne potrdi uporabnik, nato `sprejeto`.
7. Če ADR nadomešča starejšega, staremu po potrditvi uporabnika dodaj samo vrstico `> **Status:** nadomeščeno z [ADR NNNN – naslov](datoteka.md).` Preostalega besedila ne spreminjaj.
8. Če se je seznam veljavnih odločitev spremenil, posodobi razdelek o dokumentaciji v `AGENTS.md`.

## Predloga

```markdown
# <Kratek naslov odločitve>

- **Status:** predlagano
- **Datum:** <d. m. llll>

## Kontekst in opis problema

<Kaj je treba rešiti in zakaj zdaj. Na koncu vprašanje odločitve.>

## Obravnavane možnosti

1. **<Možnost>:** <kratek opis>
2. **<Možnost>:** <kratek opis>

## Odločitev in utemeljitev

Izbrana možnost: **<možnost>**, ker <razlog>.

<Zakaj druge možnosti niso bile izbrane.>

## Posledice

- Pozitivno, ker <posledica>.
- Negativno, ker <posledica>.
```
