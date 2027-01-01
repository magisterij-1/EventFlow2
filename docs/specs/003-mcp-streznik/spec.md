# Specifikacija: strežnik MCP za EventFlow

- **Status:** potrjeno
- **Uporabnik:** kodirni agent, ki dela v imenu organizatorja
- **Arhitekturna odločitev:** [ADR 0007](../../adr/0007-streznik-mcp.md)

## Namen

Kodirni agent naj EventFlow ne le razvija, ampak ga tudi uporablja: poišče dogodke, pripravi in objavi dogodek ter preveri njegovo zasedenost.

## Zahteve

- **Z1:** Strežnik je v mapi `mcp-server/`, uporablja uradni SDK in kliče samo obstoječi API backenda.
- **Z2:** Ponuja orodja za branje `isci_dogodke`, `moji_dogodki` in `zasedenost_dogodka` ter za pisanje `ustvari_dogodek` in `objavi_dogodek`. Vsako ima opis in shemo argumentov.
- **Z3:** Neveljavni argumenti se zavrnejo, preden strežnik pokliče backend. Časi morajo imeti odmik od UTC.
- **Z4:** Vir `eventflow://podatkovni-model` opiše podatke, statuse in pravila ter vsebuje trenutno vsebino `schema.sql`.
- **Z5:** Strežnik se prijavi z ločenim računom organizacije. Poverilnice prebere iz okoljskih spremenljivk in jih ne izpiše.
- **Z6:** Ko žeton poteče, se strežnik enkrat znova prijavi in ponovi zahtevo. Ob prekinjeni povezavi pisanja ne ponovi.
- **Z7:** Agent ne dobi imen in e-naslovov udeležencev, samo števila prijav.
- **Z8:** Poverilnice se pošljejo samo prek `https` ali lokalnemu backendu.
- **Z9:** Napake backenda agent dobi kot razumljivo sporočilo v slovenščini.

## Sprejemni kriteriji

1. Agent v eni nalogi ustvari dogodek, ga objavi in preveri zasedenost. *(Z1, Z2)*
2. Osnutek pred objavo ni med rezultati `isci_dogodke`, po objavi pa je. *(Z2)*
3. Dogodek s koncem pred začetkom se zavrne brez klica backenda. *(Z3)*
4. Brez poverilnic javno iskanje deluje, druga orodja pa povedo, kaj manjka. *(Z5, Z9)*
5. Agent ne more objaviti dogodka druge organizacije ali prebrati njegove zasedenosti. *(Z5)*
6. Odgovor o zasedenosti ne vsebuje podatkov o udeležencih. *(Z7)*

## Zunaj obsega

- namestitev strežnika MCP v oblak
- prijavljanje udeležencev na dogodke in odpovedovanje prijav
- spremembe backenda in sheme baze
