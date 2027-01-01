const assert = require("node:assert/strict");
const { once } = require("node:events");
const { after, before, beforeEach, test } = require("node:test");

process.env.JWT_SECRET = "test-secret-that-is-at-least-32-characters";

const { createToken, hashPassword } = require("../auth");
const app = require("../server");
const pool = require("../db");

let server;
let baseUrl;

before(async () => {
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

beforeEach((context) => {
  context.mock.method(pool, "query", async () => {
    throw new Error("Unexpected PostgreSQL query");
  });
});

after(async () => {
  if (!server?.listening) return;

  const closed = once(server, "close");
  server.close();
  await closed;
});

async function request(path, options) {
  const response = await fetch(new URL(path, baseUrl), options);
  return { status: response.status, body: await response.json() };
}

function postJson(path, body) {
  return request(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
}

const participant = {
  firstName: "Ana",
  lastName: "Novak",
  email: "ana@example.com",
  password: "test-password"
};

const organization = {
  name: "Društvo",
  email: "drustvo@example.com",
  password: "test-password"
};

test("GET / reports that the API is running", async () => {
  const result = await request("/");
  assert.equal(result.status, 200);
  assert.deepEqual(result.body, { message: "EventFlow backend deluje!" });
});

test("protected API requires a token", async () => {
  const result = await request("/api/protected");
  assert.equal(result.status, 401);
  assert.equal(result.body.message, "Za dostop je potrebna prijava.");
});

test("protected API rejects an authorization scheme other than Bearer", async () => {
  const result = await request("/api/protected", {
    headers: { Authorization: "Basic Zm9vOmJhcg==" }
  });
  assert.equal(result.status, 401);
});

test("participant registration requires a first name", async () => {
  const result = await postJson("/api/users/register", { ...participant, firstName: "" });
  assert.equal(result.status, 400);
  assert.equal(result.body.message, "Izpolni vsa obvezna polja.");
});

test("participant registration rejects a password shorter than eight characters", async () => {
  const result = await postJson("/api/users/register", { ...participant, password: "1234567" });
  assert.equal(result.status, 400);
  assert.equal(result.body.message, "Geslo mora vsebovati vsaj 8 znakov.");
});

test("participant registration rejects an invalid email address", async () => {
  const result = await postJson("/api/users/register", { ...participant, email: "ana@example" });
  assert.equal(result.status, 400);
  assert.equal(result.body.message, "Vnesi veljaven e-poštni naslov.");
});

test("organization registration rejects a blank name", async () => {
  const result = await postJson("/api/organizations/register", { ...organization, name: "   " });
  assert.equal(result.status, 400);
  assert.equal(result.body.message, "Izpolnite vsa obvezna polja.");
});

test("organization registration rejects an invalid email address", async () => {
  const result = await postJson("/api/organizations/register", { ...organization, email: "invalid" });
  assert.equal(result.status, 400);
  assert.equal(result.body.message, "Vnesite veljaven e-poštni naslov.");
});

test("public events require a positive integer category ID", async () => {
  const result = await request("/api/events?categoryId=0");
  assert.equal(result.status, 400);
  assert.equal(result.body.message, "Neveljavna kategorija.");
});

test("public events reject a date outside the YYYY-MM-DD format", async () => {
  const result = await request("/api/events?date=23-11-2026");
  assert.equal(result.status, 400);
  assert.equal(result.body.message, "Neveljaven datum.");
});

test("public events limit results to published events and apply all supplied filters", async () => {
  const event = { id: 42, title: "Jazz večer" };
  const query = pool.query.mock;
  query.mockImplementation(async () => ({ rows: [event] }));

  const result = await request("/api/events?search=%20Jazz%20&categoryId=2&date=2026-12-05");

  assert.equal(result.status, 200);
  assert.deepEqual(result.body, { events: [event] });
  assert.equal(query.callCount(), 1);
  const [sql, parameters] = query.calls[0].arguments;
  assert.match(sql, /events\.status = 'PUBLISHED'/);
  assert.match(sql, /events\.title ILIKE \$1/);
  assert.match(sql, /events\.category_id = \$2/);
  assert.match(sql, /events\.start_date::date = \$3::date/);
  assert.deepEqual(parameters, ["%Jazz%", 2, "2026-12-05"]);
});

test("participant registration stores a hashed password and returns a participant session", async () => {
  const query = pool.query.mock;
  query.mockImplementation(async () => ({ rows: [] }));

  const result = await postJson("/api/users/register", { ...participant, email: " Ana@Example.com " });

  assert.equal(result.status, 201);
  assert.equal(result.body.user.role, "PARTICIPANT");
  assert.equal(result.body.user.email, "ana@example.com");
  assert.equal(typeof result.body.token, "string");
  const [sql, parameters] = query.calls[0].arguments;
  assert.match(sql, /INSERT INTO accounts/);
  assert.match(sql, /INSERT INTO users/);
  assert.match(parameters[2], /^scrypt\$/);
  assert.ok(!parameters.includes(participant.password));
});

test("participant registration reports a duplicate email address", async () => {
  pool.query.mock.mockImplementation(async () => {
    throw Object.assign(new Error("duplicate key"), { code: "23505" });
  });

  const result = await postJson("/api/users/register", participant);

  assert.equal(result.status, 409);
  assert.equal(result.body.message, "Uporabnik s tem e-poštnim naslovom že obstaja.");
});

test("organization registration rejects a password shorter than eight characters", async () => {
  const result = await postJson("/api/organizations/register", { ...organization, password: "short" });
  assert.equal(result.status, 400);
  assert.equal(result.body.message, "Geslo mora vsebovati vsaj 8 znakov.");
});

test("login requires an email address and a password", async () => {
  const result = await postJson("/api/auth/login", { email: "ana@example.com" });
  assert.equal(result.status, 400);
  assert.equal(result.body.message, "Vnesite e-poštni naslov in geslo.");
});

test("login rejects an unknown email address", async () => {
  pool.query.mock.mockImplementation(async () => ({ rows: [] }));

  const result = await postJson("/api/auth/login", { email: "nobody@example.com", password: "test-password" });

  assert.equal(result.status, 401);
  assert.equal(result.body.message, "Napačen e-poštni naslov ali geslo.");
});

test("login rejects a wrong password and accepts the right one", async () => {
  const account = {
    id: "8c1f4c56-62a4-4d55-9b1a-4b7f4fd0a001",
    email: "ana@example.com",
    role: "PARTICIPANT",
    password_hash: await hashPassword("test-password"),
    first_name: "Ana",
    last_name: "Novak"
  };
  pool.query.mock.mockImplementation(async () => ({ rows: [account] }));

  const wrong = await postJson("/api/auth/login", { email: "ana@example.com", password: "wrong-password" });
  assert.equal(wrong.status, 401);

  const right = await postJson("/api/auth/login", { email: "ANA@example.com", password: "test-password" });
  assert.equal(right.status, 200);
  assert.deepEqual(right.body.user, {
    id: account.id,
    email: "ana@example.com",
    role: "PARTICIPANT",
    firstName: "Ana",
    lastName: "Novak"
  });

  const protectedResult = await request("/api/protected", {
    headers: { Authorization: `Bearer ${right.body.token}` }
  });
  assert.equal(protectedResult.status, 200);
  assert.equal(protectedResult.body.user.id, account.id);
  assert.deepEqual(protectedResult.body.user.roles, ["PARTICIPANT"]);
});

test("protected API rejects a token with a modified payload", async () => {
  const token = await createToken({ id: "user-1", email: "ana@example.com", role: "PARTICIPANT" });
  const [header, , signature] = token.split(".");
  const forgedPayload = Buffer.from(JSON.stringify({ sub: "user-1", role: "ORGANIZER", iss: "eventflow" })).toString("base64url");

  const result = await request("/api/organizer", {
    headers: { Authorization: `Bearer ${header}.${forgedPayload}.${signature}` }
  });

  assert.equal(result.status, 401);
});

test("organizer API forbids a participant token", async () => {
  const token = await createToken({ id: "user-1", email: "ana@example.com", role: "PARTICIPANT" });

  const result = await request("/api/organizer", {
    headers: { Authorization: `Bearer ${token}` }
  });

  assert.equal(result.status, 403);
  assert.equal(result.body.message, "Za dostop nimate ustreznih pravic.");
});


const EXPORT_PATH = "/api/events/42/registrations/export";

async function authorization(role, id = "org-1") {
  const token = await createToken({ id, email: "org@example.com", role });
  return { headers: { Authorization: `Bearer ${token}` } };
}

test("registration export returns a CSV attachment for the organizer's own event", async () => {
  const query = pool.query.mock;
  query.mockImplementation(async (sql) => ({
    rows: sql.includes("FROM registrations")
      ? [{
          first_name: "Žan",
          last_name: "Novak",
          email: "zan@example.com",
          registration_status: "WAITLISTED",
          registration_date: new Date("2026-12-05T17:30:00Z")
        }]
      : [{ id: 42 }]
  }));

  const response = await fetch(new URL(EXPORT_PATH, baseUrl), await authorization("ORGANIZER"));
  // response.text() odstrani BOM, zato preverimo surove bajte.
  const body = Buffer.from(await response.arrayBuffer()).toString("utf8");

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "text/csv; charset=utf-8");
  assert.equal(
    response.headers.get("content-disposition"),
    "attachment; filename=udelezenci-dogodek-42.csv"
  );
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(
    body,
    "\uFEFFIme;Priimek;E-pošta;Status;Datum prijave\r\n" +
      "Žan;Novak;zan@example.com;Čakalni seznam;2026-12-05 18:30\r\n"
  );
  assert.deepEqual(query.calls[0].arguments[1], [42, "org-1"]);
});

test("registration export requires a token", async () => {
  const result = await request(EXPORT_PATH);
  assert.equal(result.status, 401);
});

test("registration export forbids a participant token", async () => {
  const result = await request(EXPORT_PATH, await authorization("PARTICIPANT"));
  assert.equal(result.status, 403);
});

test("registration export rejects an invalid event ID", async () => {
  const result = await request("/api/events/abc/registrations/export", await authorization("ORGANIZER"));
  assert.equal(result.status, 400);
  assert.equal(result.body.message, "Neveljaven ID dogodka.");
});

test("registration export does not read registrations of another organizer's event", async () => {
  const query = pool.query.mock;
  query.mockImplementation(async () => ({ rows: [] }));

  const result = await request(EXPORT_PATH, await authorization("ORGANIZER", "org-2"));

  assert.equal(result.status, 404);
  assert.equal(result.body.message, "Dogodek ne obstaja ali pa ga niste ustvarili vi.");
  assert.equal(query.callCount(), 1);
  assert.deepEqual(query.calls[0].arguments[1], [42, "org-2"]);
});

test("registration export hides database error details", async () => {
  const result = await request(EXPORT_PATH, await authorization("ORGANIZER"));
  assert.equal(result.status, 500);
  assert.deepEqual(result.body, { message: "Pri izvozu prijav je prišlo do napake." });
});

const CANCEL_PATH = "/api/events/42/cancel-registration";

// Nadomesti povezavo za transakcijo in vrne seznam izvedenih poizvedb.
function mockCancellation(context, {
  event = { id: 42, max_participants: 1, can_promote: true },
  registration = { id: 7, status: "CONFIRMED" },
  confirmedCount = 0,
  promotionError
} = {}) {
  const queries = [];
  const release = context.mock.fn();

  context.mock.method(pool, "connect", async () => ({
    release,
    query: async (sql, params) => {
      queries.push({ sql, params });

      if (sql.includes("FROM events")) return { rows: event ? [event] : [] };
      if (sql.includes("COUNT(*)")) return { rows: [{ confirmed_count: confirmedCount }] };
      if (sql.includes("SET status = 'CANCELLED'")) {
        return { rows: [{ ...registration, event_id: 42, status: "CANCELLED" }] };
      }
      if (sql.includes("SET status = 'CONFIRMED'")) {
        if (promotionError) throw promotionError;
        return { rows: [] };
      }
      if (sql.includes("FROM registrations")) return { rows: registration ? [registration] : [] };
      return { rows: [] };
    }
  }));

  return {
    release,
    indexOf: (text) => queries.findIndex(({ sql }) => sql.includes(text)),
    find: (text) => queries.find(({ sql }) => sql.includes(text))
  };
}

async function cancelRegistration(role = "PARTICIPANT") {
  return request(CANCEL_PATH, { method: "PATCH", ...await authorization(role, "user-1") });
}

test("cancelling a confirmed registration promotes from the waitlist before the commit", async (context) => {
  const database = mockCancellation(context);

  const result = await cancelRegistration();

  assert.equal(result.status, 200);
  assert.deepEqual(database.find("SET status = 'CONFIRMED'").params, [42, 1]);
  assert.ok(database.indexOf("SET status = 'CANCELLED'") < database.indexOf("COUNT(*)"));
  assert.ok(database.indexOf("SET status = 'CONFIRMED'") < database.indexOf("COMMIT"));
  assert.equal(database.release.mock.callCount(), 1);
});

test("cancelling a confirmed registration fills every free place", async (context) => {
  const database = mockCancellation(context, {
    event: { id: 42, max_participants: 5, can_promote: true },
    confirmedCount: 3
  });

  const result = await cancelRegistration();

  assert.equal(result.status, 200);
  assert.deepEqual(database.find("SET status = 'CONFIRMED'").params, [42, 2]);
});

test("cancelling a confirmed registration promotes nobody when the event is still full", async (context) => {
  const database = mockCancellation(context, { confirmedCount: 1 });

  const result = await cancelRegistration();

  assert.equal(result.status, 200);
  assert.equal(database.find("SET status = 'CONFIRMED'"), undefined);
});

test("cancelling a waitlisted registration promotes nobody", async (context) => {
  const database = mockCancellation(context, { registration: { id: 7, status: "WAITLISTED" } });

  const result = await cancelRegistration();

  assert.equal(result.status, 200);
  assert.equal(result.body.message, "Prijava na čakalni listi je bila uspešno odpovedana.");
  assert.equal(database.find("SET status = 'CONFIRMED'"), undefined);
});

test("cancelling promotes nobody when the event has started or is not published", async (context) => {
  const database = mockCancellation(context, {
    event: { id: 42, max_participants: 1, can_promote: false }
  });

  const result = await cancelRegistration();

  assert.equal(result.status, 200);
  assert.equal(database.find("SET status = 'CONFIRMED'"), undefined);
});

test("a failed promotion rolls back the cancellation", async (context) => {
  const database = mockCancellation(context, { promotionError: new Error("database details") });

  const result = await cancelRegistration();

  assert.equal(result.status, 500);
  assert.deepEqual(result.body, { message: "Pri odpovedi prijave je prišlo do napake." });
  assert.notEqual(database.indexOf("ROLLBACK"), -1);
  assert.equal(database.indexOf("COMMIT"), -1);
  assert.equal(database.release.mock.callCount(), 1);
});

test("cancellation response contains only the participant's own registration", async (context) => {
  mockCancellation(context);

  const result = await cancelRegistration();

  assert.deepEqual(result.body, {
    message: "Prijava je bila uspešno odpovedana. Mesto je sproščeno.",
    registration: { id: 7, event_id: 42, status: "CANCELLED" }
  });
});

test("cancellation requires a token", async () => {
  const result = await request(CANCEL_PATH, { method: "PATCH" });
  assert.equal(result.status, 401);
});

test("cancellation forbids an organizer token", async () => {
  const result = await cancelRegistration("ORGANIZER");
  assert.equal(result.status, 403);
});

test("cancellation rejects an invalid event ID", async () => {
  const result = await request("/api/events/abc/cancel-registration", {
    method: "PATCH",
    ...await authorization("PARTICIPANT")
  });
  assert.equal(result.status, 400);
  assert.equal(result.body.message, "Neveljaven ID dogodka.");
});

test("cancellation reports an unknown event", async (context) => {
  const database = mockCancellation(context, { event: null });

  const result = await cancelRegistration();

  assert.equal(result.status, 404);
  assert.equal(result.body.message, "Dogodek ne obstaja.");
  assert.notEqual(database.indexOf("ROLLBACK"), -1);
});

test("cancellation reports a missing active registration", async (context) => {
  const database = mockCancellation(context, { registration: null });

  const result = await cancelRegistration();

  assert.equal(result.status, 409);
  assert.equal(result.body.message, "Na ta dogodek nimate aktivne prijave.");
  assert.deepEqual(database.find("FROM registrations").params, [42, "user-1"]);
});

test("own registrations include the waitlist position", async () => {
  const query = pool.query.mock;
  const registrations = [
    { registration_id: 7, registration_status: "WAITLISTED", waitlist_position: 2 },
    { registration_id: 8, registration_status: "CONFIRMED", waitlist_position: null }
  ];
  query.mockImplementation(async () => ({ rows: registrations }));

  const result = await request("/api/registrations/my", await authorization("PARTICIPANT", "user-1"));

  assert.equal(result.status, 200);
  assert.deepEqual(result.body, { registrations });
  assert.match(query.calls[0].arguments[0], /AS waitlist_position/);
  assert.deepEqual(query.calls[0].arguments[1], ["user-1"]);
});
