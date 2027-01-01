---
name: pisanje-testov
description: Konvencije in vzorci za teste v projektu EventFlow - node:test za backend, Vitest in Testing Library za frontend. Uporabi ga, kadar dodajaš ali popravljaš teste, pišeš test za novo funkcionalnost ali ponavljaš napako s testom.
---

# Pisanje testov

## Skupna pravila

- Imena testov so v angleščini in opišejo vedenje: `"organizer API forbids a participant token"`.
- En test preverja eno vedenje.
- Preverjaj, kar vidi odjemalec ali uporabnik: status, telo odgovora, besedilo na zaslonu.
- Testi ne uporabljajo prave baze, omrežja ali datotek `.env`.
- Pričakovana slovenska sporočila zapiši dobesedno.
- Pri novem testu preveri, da res lahko pade: začasno pokvari preverjano vedenje ali test napiši pred kodo.

## Backend (`backend/test/*.test.js`)

Teste poti dodaj v `server.test.js`, kjer so že pripravljeni `request`, `postJson` in zagon strežnika. Čiste funkcije testiraj v svoji datoteki.

`beforeEach` nadomesti `pool.query` s funkcijo, ki vrže napako. Test, ki potrebuje bazo, mora zato odgovore določiti sam:

```js
test("organizer cannot open registrations of another organizer's event", async () => {
  const query = pool.query.mock;
  query.mockImplementation(async () => ({ rows: [] }));
  const token = await createToken({ id: "org-1", email: "org@example.com", role: "ORGANIZER" });

  const result = await request("/api/events/42/registrations", {
    headers: { Authorization: `Bearer ${token}` }
  });

  assert.equal(result.status, 404);
  assert.deepEqual(query.calls[0].arguments[1], [42, "org-1"]);
});
```

- Če pot izvede več poizvedb, odgovor izberi glede na besedilo SQL (`sql.includes("FROM events")`), ne glede na vrstni red klicev.
- `request` odgovor vedno prebere kot JSON. Za drugačno vsebino uporabi `fetch(new URL(pot, baseUrl))`.
- Pri zaščiteni poti preveri primer brez žetona (401), napačno vlogo (403) in tuj dogodek (404).

### Poti s transakcijo

Te poti kličejo `pool.connect()` in poizvedbe izvajajo na vrnjeni povezavi. Nadomesti jo z objektom, ki ima `query` in `release`, ter si zapomni izvedene poizvedbe:

```js
test("a failed update rolls back the transaction", async (context) => {
  const queries = [];
  const release = context.mock.fn();
  context.mock.method(pool, "connect", async () => ({
    release,
    query: async (sql) => {
      queries.push(sql);
      if (sql.includes("FROM events")) return { rows: [{ id: 42 }] };
      if (sql.includes("UPDATE registrations")) throw new Error("database details");
      return { rows: [{ id: 7, status: "CONFIRMED" }] };
    }
  }));

  const result = await request("/api/events/42/cancel-registration", {
    method: "PATCH",
    ...await authorization("PARTICIPANT", "user-1")
  });

  assert.equal(result.status, 500);
  assert.ok(queries.includes("ROLLBACK"));
  assert.ok(!queries.includes("COMMIT"));
  assert.equal(release.mock.callCount(), 1);
});
```

- Za odpoved prijave je že pripravljena funkcija `mockCancellation`.
- Preveri, da se povezane spremembe izvedejo pred `COMMIT`, da napaka sproži `ROLLBACK` in da se povezava vedno sprosti.
- Nadomeščena baza SQL-a ne izvede. Razvrščanje, štetje in zaklepanje zato enkrat preveri še na začasni lokalni bazi PostgreSQL. `DATABASE_URL` nastavi izrecno v ukazu, ker `backend/.env` morda kaže na drugo bazo.

## Frontend (`frontend/test/*.test.jsx`)

V `App.test.jsx` so že pripravljeni `fetchMock`, `signInAs(role)` in `openDiscover()`.

```jsx
it('shows an error returned by the events API', async () => {
  fetchMock.mockResolvedValueOnce({
    ok: false,
    json: async () => ({ message: 'Pri pridobivanju dogodkov je prišlo do napake.' }),
  })

  openDiscover()

  expect(await screen.findByText('Pri pridobivanju dogodkov je prišlo do napake.')).toBeTruthy()
})
```

- Elemente išči z `getByRole` in `getByLabelText`, ne po razredih CSS.
- Na rezultat klica API-ja počakaj s `findBy...` ali `waitFor`.
- Uporabljaj `toBeTruthy()` in `toBeNull()`, ker `jest-dom` ni nameščen.
- Preveri tudi poslano zahtevo: naslov, metodo in glavo `Authorization`.
- Omrežno napako vrzi šele ob klicu `fetchMock`. Vnaprej ustvarjen `Promise.reject(...)` Vitest javi kot nezajeto napako.
- Funkcije brskalnika, ki jih jsdom nima (npr. `URL.createObjectURL`), nadomesti v testu in jih po njem obnovi.

## Zagon

Poženi `npm test` in `npm run lint` v paketu, ki si ga spremenil. Posamezen test poženeš z:

- backend: `node --test --test-name-pattern="organizer"`
- frontend: `npx vitest run -t "events API"`

Pred oddajo vedno poženi celoten nabor. Uspeh potrdi izhodna koda 0, ne le število uspešnih testov: nezajeta napaka podre cevovod, čeprav vsi testi uspejo.
