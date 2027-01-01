# Specifikacija: upravljanje čakalne liste

- **Status:** potrjeno
- **Uporabniška zgodba:** [US-07](../../05-uporabniske-zgodbe.md)
- **Uporabniška vloga:** registrirani uporabnik (udeleženec)

## Namen

Kot registrirani uporabnik želim biti uvrščen na čakalno listo, ko je dogodek poln, da lahko dobim mesto, če kdo odpove prijavo.

Uvrstitev na čakalno listo že deluje. Ko nekdo odpove potrjeno prijavo, pa se mesto samo sprosti: čakajoči ga ne dobijo, zasede ga lahko kdorkoli, ki se prijavi naslednji. Čakajoči tudi ne vedo, kateri so na vrsti.

## Zahteve

### Vrstni red

- **Z1:** Ko je dogodek poln in je čakalna lista omogočena, se nova prijava uvrsti na konec čakalne liste. *(že deluje, mora ostati)*
- **Z2:** Vrstni red določa čas prijave, od najstarejše. Pri enakem času odloča nižji ID prijave.
- **Z3:** Kdor prijavo odpove in se znova prijavi, gre na konec vrste.

### Dodelitev mesta

- **Z4:** Ob odpovedi potrjene prijave sistem sproščeno mesto samodejno dodeli prvemu na čakalni listi: njegova prijava dobi status `CONFIRMED`. Dodatna potrditev udeleženca ni potrebna.
- **Z5:** Odpoved in dodelitev se izvedeta v isti transakciji. Če dodelitev ne uspe, tudi odpoved ne obvelja. Ob sočasnih odpovedih in prijavah število potrjenih prijav nikoli ne preseže največjega števila udeležencev.
- **Z6:** Mesto se dodeli tudi po izteku roka za prijavo, vendar samo, če je dogodek objavljen in se še ni začel.
- **Z7:** Če je zaradi odpovedi pred uvedbo te funkcionalnosti prostih več mest, se ob naslednji odpovedi potrjene prijave po vrsti zapolnijo vsa.
- **Z8:** Odpoved prijave na čakalni listi nikomur ne dodeli mesta, ostali za njo pa se pomaknejo naprej.

### Prikaz

- **Z9:** Udeleženec v »Mojih prijavah« pri prijavi na čakalni listi vidi svoje mesto v vrsti, npr. »Mesto na čakalnem seznamu: 2«. Pri drugih statusih se mesto ne prikaže.
- **Z10:** Status in mesto v vrsti se ob vsakem odprtju »Mojih prijav« na novo prebereta iz baze.

### Zasebnost

- **Z11:** Udeleženec vidi samo svoje mesto v vrsti. Odgovor na odpoved ne razkrije, kdo je dobil mesto.

## Sprejemni kriteriji

1. Dogodek z enim mestom ima potrjeno Ano, na čakalni listi pa Bojana in nato Cvetko. Ko Ana odpove, je Bojan potrjen, Cvetka pa je na čakalni listi prva. *(Z2, Z4, Z9)*
2. Ko v istem izhodišču odpove Bojan, Ana ostane potrjena, Cvetka pa se z drugega mesta pomakne na prvo. *(Z8, Z9)*
3. Ko se Ana po odpovedi znova prijavi, je na čakalni listi za Cvetko. *(Z1, Z3)*
4. Odpoved po izteku roka za prijavo, a pred začetkom dogodka, dodeli mesto prvemu čakajočemu. Odpoved po začetku dogodka ga ne dodeli. *(Z6)*
5. Odpoved pri dogodku brez čakajočih uspe in samo sprosti mesto. *(Z4)*
6. Če pri dodeljevanju mesta pride do napake, API vrne 500, prijava pa ostane potrjena. *(Z5)*
7. Pri dveh prostih mestih po odpovedi in treh čakajočih prva dva dobita mesto, tretji pa je na vrsti prvi. *(Z7)*
8. Potrjena in odpovedana prijava v »Mojih prijavah« nimata prikazanega mesta v vrsti. *(Z9)*
9. Odgovor API-ja na odpoved ne vsebuje podatkov o drugih udeležencih. *(Z11)*

## Zunaj obsega

- ponudba mesta, ki jo mora udeleženec v določenem času potrditi
- e-poštno obvestilo o dodeljenem mestu (US-10); udeleženec spremembo vidi v »Mojih prijavah«
- ročno premikanje vrstnega reda s strani organizatorja
- dodelitev mest ob povečanju števila udeležencev (urejanje dogodkov, US-08)
- samodejna zapolnitev starih prostih mest brez nove odpovedi; do takrat lahko tako mesto zasede nova prijava
- spremembe sheme baze
