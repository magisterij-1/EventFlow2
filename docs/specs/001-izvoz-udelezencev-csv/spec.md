# Specifikacija: izvoz seznama udeležencev v CSV

- **Status:** potrjeno
- **Uporabniška zgodba:** [US-11](../../05-uporabniske-zgodbe.md)
- **Uporabniška vloga:** organizator

## Namen

Kot organizator želim izvoziti seznam udeležencev svojega dogodka v datoteko CSV, da lahko podatke uporabim za lažje načrtovanje in izvedbo dogodka.

Organizator danes vidi prijave samo v aplikaciji (»Moji dogodki« → prijave na dogodek). Za seznam prisotnih ali obdelavo v Excelu jih mora prepisati ročno.

## Zahteve

### Izvoz

- **Z1:** V pogledu prijav na dogodek je gumb »Izvozi CSV«. Prikazan je, ko ima dogodek vsaj eno prijavo.
- **Z2:** Klik na gumb prenese datoteko `udelezenci-dogodek-<ID>.csv`.
- **Z3:** Izvoz vsebuje vse prijave na dogodek: potrjene, na čakalnem seznamu in odpovedane. Razvrščene so po času prijave, od najstarejše.
- **Z4:** Podatki se ob vsakem izvozu na novo preberejo iz baze.

### Vsebina datoteke

- **Z5:** Prva vrstica je glava, nato sledi po ena vrstica za vsako prijavo.

| Stolpec | Vsebina | Primer |
| --- | --- | --- |
| Ime | ime udeleženca | Ana |
| Priimek | priimek udeleženca | Novak |
| E-pošta | e-poštni naslov | ana@example.com |
| Status | `Potrjena`, `Čakalni seznam` ali `Odpovedana` | Potrjena |
| Datum prijave | datum in ura po slovenskem času | 2026-12-05 18:30 |

- **Z6:** Datoteka se v Excelu s slovenskimi nastavitvami pravilno odpre z dvojnim klikom: stolpci so ločeni s podpičjem, šumniki so pravilni (UTF-8 z oznako BOM).
- **Z7:** Podpičja, narekovaji in prelomi vrstic v podatkih ne pokvarijo stolpcev.
- **Z8:** Vrednosti, ki bi jih Excel razumel kot formulo (npr. ime `=1+1`), se izvozijo kot navadno besedilo. Ime vpiše udeleženec sam, zato bi sicer lahko organizatorju podtaknil formulo.

### Dostop

- **Z9:** Izvoz je na voljo samo prijavljenemu organizatorju in samo za dogodke, ki jih je ustvaril sam.

## Sprejemni kriteriji

1. Organizator pri svojem dogodku s prijavami klikne »Izvozi CSV« in dobi datoteko z glavo in po eno vrstico za vsako prijavo. *(Z1, Z2, Z5)*
2. Dogodek s potrjeno, čakajočo in odpovedano prijavo izvozi vse tri z ustreznim slovenskim statusom. *(Z3, Z5)*
3. Ime `Žan; "Žane"` je po odprtju v enem stolpcu in nespremenjeno. *(Z6, Z7)*
4. Ime `=1+1` se v preglednici ne izračuna. *(Z8)*
5. Zahteva brez prijave vrne 401, zahteva udeleženca 403, neveljaven ID dogodka 400, tuj ali neobstoječ dogodek pa 404. V nobenem primeru odgovor ne vsebuje podatkov o udeležencih. *(Z9)*
6. Dogodek brez prijav v vmesniku nima gumba za izvoz. API zanj vrne datoteko samo z glavo. *(Z1, Z5)*
7. Če izvoz ne uspe, organizator vidi sporočilo o napaki, seznam prijav pa ostane prikazan. Med pripravo datoteke je gumb onemogočen.

## Zunaj obsega

- izbira stolpcev ali filtriranje po statusu pred izvozom
- druge oblike (XLSX, PDF)
- izvoz več dogodkov hkrati
- pošiljanje datoteke po e-pošti
- spremembe sheme baze
