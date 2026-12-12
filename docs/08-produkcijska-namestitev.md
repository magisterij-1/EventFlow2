# Produkcijska namestitev EventFlowa

Job `build` iz produkcijskega frontenda in backenda sestavi sliko Docker za Linux AMD64. Preden sliko shrani kot artefakt, jo zažene ob začasni bazi PostgreSQL. Preveri, da strežnik vrne frontend in seznam dogodkov, ustvari kategorije, registrira preizkusni račun, zavrne napačno geslo in prijavi uporabnika.

Job `deploy` po uspešnih jobih `lint`, `test` in `build` ob pushu na `main` prenese to sliko iz istega zagona, jo objavi v GHCR in njen digest namesti na Render. Frontend in API sta na istem javnem naslovu, zato Vite pri gradnji dobi `VITE_API_URL=/api`.

Prijava uporabnikov je del aplikacije ([ADR 0006](adr/0006-lastna-avtentikacija-jwt.md)). Produkcija zato potrebuje samo storitev z aplikacijo in eno bazo PostgreSQL.

## Priprava Renderja

1. Ustvari bazo **Render Postgres** v regiji, v kateri bo tekla aplikacija (privzeto `frankfurt`). Kopiraj njen **Internal Database URL**. Ob vsakem zagonu aplikacijska slika izvede `backend/database/schema.sql`, ki ustvari manjkajoče tabele in privzete kategorije. Obstoječe tabele in podatki se ohranijo.
2. V **Account settings → API Keys** ustvari ključ Render API.
3. V nastavitvah delovnega prostora dodaj **Registry Credential** za `ghcr.io` z GitHub žetonom, ki ima pravico `read:packages`. Render s to poverilnico prenese zasebno sliko forka. Za objavo slike GitHub Actions uporabi vgrajeni `GITHUB_TOKEN`.
4. Zapiši si ID delovnega prostora in ID poverilnice. Vrneta ju Render API-ja `GET https://api.render.com/v1/owners` in `GET https://api.render.com/v1/registrycredentials`, ki ju pokličeš z glavo `Authorization: Bearer <ključ API>`.

Storitve za aplikacijo ni treba ustvariti ročno. Ob prvem deployu jo ustvari workflow.

Dokumentacija ponudnika je na voljo v navodilih za [slike Render](https://render.com/docs/deploying-an-image).

## Nastavitve GitHuba

V **Settings → Environments → production** dodaj naslednje skrivnosti:

| Skrivnost | Vrednost |
| --- | --- |
| `RENDER_API_KEY` | Ključ Render API iz 2. koraka. |
| `DATABASE_URL` | Notranji povezovalni URL baze iz 1. koraka. |
| `JWT_SECRET` | Naključna skrivnost z vsaj 32 znaki, npr. izpis `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. |

V istem okolju dodaj spremenljivki `RENDER_OWNER_ID` in `RENDER_REGISTRY_CREDENTIAL_ID`. Po potrebi lahko nastaviš še `RENDER_SERVICE_NAME` (privzeto `eventflow-production`), `RENDER_REGION` (privzeto `frankfurt`, naj se ujema z bazo) in `RENDER_PLAN` (privzeto `free`).

Repozitorijska spremenljivka `PRODUCTION_KEYCLOAK_URL` ter skrivnost `KEYCLOAK_BACKEND_CLIENT_SECRET` se ne uporabljata več in ju lahko izbrišeš.

## Potek namestitve

1. `render-production.mjs --check-config` pred objavo slike preveri, da so nastavljene vse skrivnosti in spremenljivke, da ima `JWT_SECRET` vsaj 32 znakov in da Render sprejme ključ API za izbrani delovni prostor.
2. Slika se objavi v GHCR, Render pa dobi njen digest, zato namesti točno tisto sliko, ki jo je preizkusil `build`.
3. Pri prvem deployu workflow ustvari slikovno spletno storitev. Pri vsakem naslednjem posodobi njene okoljske spremenljivke (`DATABASE_URL`, `JWT_SECRET`) iz okolja `production`, zato rotacija skrivnosti zahteva samo spremembo na GitHubu.
4. Po uspešni namestitvi workflow preveri javni frontend, seznam dogodkov in endpoint za prijavo, nato pa objavi javni URL v okolju `production`.

Če zamenjaš `JWT_SECRET`, se morajo vsi uporabniki ob naslednjem obisku znova prijaviti.
