const { randomUUID } = require("node:crypto");
const express = require("express");
const cors = require("cors");
require("dotenv").config();

const {
  authenticateToken,
  requireRole
} = require("./middleware/auth");

const {
  createToken,
  getSecret,
  hashPassword,
  verifyPasswordOrDummy
} = require("./auth");

const { registrationsToCsv } = require("./csv");

const app = express();
const pool = require("./db");

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 8;

app.use(cors());
app.use(express.json());

if (process.env.FRONTEND_DIST_DIR) {
  app.use(express.static(process.env.FRONTEND_DIST_DIR));
}

app.get("/", (req, res) => {
  res.json({ message: "EventFlow backend deluje!" });
});

app.get("/api/protected", authenticateToken, (req, res) => {
  res.json({
    message: "Uspešno ste dostopali do zaščitenega API-ja.",
    user: req.user
  });
});

function sessionResponse(token, account) {
  return {
    token,
    user: {
      id: account.id,
      email: account.email,
      role: account.role,
      firstName: account.firstName,
      lastName: account.lastName,
      name: account.name
    }
  };
}

app.post("/api/users/register", async (req, res) => {
  const { firstName, lastName, email, password } = req.body;

  if (!firstName?.trim() || !lastName?.trim() || !email || !password) {
    return res.status(400).json({
      message: "Izpolni vsa obvezna polja."
    });
  }

  if (typeof password !== "string" || password.length < MIN_PASSWORD_LENGTH) {
    return res.status(400).json({
      message: "Geslo mora vsebovati vsaj 8 znakov."
    });
  }

  if (typeof email !== "string" || !EMAIL_REGEX.test(email.trim())) {
    return res.status(400).json({
      message: "Vnesi veljaven e-poštni naslov."
    });
  }

  const account = {
    id: randomUUID(),
    email: email.trim().toLowerCase(),
    role: "PARTICIPANT",
    firstName: firstName.trim(),
    lastName: lastName.trim()
  };

  try {
    const passwordHash = await hashPassword(password);

    // Račun in profil udeleženca nastaneta v eni poizvedbi, zato ob napaki
    // ne ostane nobeden od zapisov.
    await pool.query(
      `WITH account AS (
         INSERT INTO accounts (id, email, password_hash, role)
         VALUES ($1, $2, $3, 'PARTICIPANT')
         RETURNING id, email
       )
       INSERT INTO users (account_id, first_name, last_name, email)
       SELECT id, $4, $5, email FROM account`,
      [account.id, account.email, passwordHash, account.firstName, account.lastName]
    );

    const token = await createToken(account);

    return res.status(201).json({
      message: "Registracija udeleženca je bila uspešna.",
      ...sessionResponse(token, account)
    });
  } catch (error) {
    console.error("Napaka pri registraciji udeleženca:", error.message);

    if (error.code === "23505") {
      return res.status(409).json({
        message: "Uporabnik s tem e-poštnim naslovom že obstaja."
      });
    }

    return res.status(500).json({
      message: "Registracija ni uspela. Poskusi znova."
    });
  }
});

app.post("/api/organizations/register", async (req, res) => {
  const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
  const email = typeof req.body.email === "string"
    ? req.body.email.trim().toLowerCase()
    : "";
  const password = req.body.password;

  if (
    !name ||
    !email ||
    typeof password !== "string" ||
    !password
  ) {
    return res.status(400).json({
      message: "Izpolnite vsa obvezna polja."
    });
  }

  if (!EMAIL_REGEX.test(email)) {
    return res.status(400).json({
      message: "Vnesite veljaven e-poštni naslov."
    });
  }

  if (password.length < MIN_PASSWORD_LENGTH) {
    return res.status(400).json({
      message: "Geslo mora vsebovati vsaj 8 znakov."
    });
  }

  const account = {
    id: randomUUID(),
    email,
    role: "ORGANIZER",
    name
  };

  try {
    const passwordHash = await hashPassword(password);

    const result = await pool.query(
      `WITH account AS (
         INSERT INTO accounts (id, email, password_hash, role)
         VALUES ($1, $2, $3, 'ORGANIZER')
         RETURNING id, email
       )
       INSERT INTO organizations (account_id, name, email)
       SELECT id, $4, email FROM account
       RETURNING account_id, name, email`,
      [account.id, account.email, passwordHash, account.name]
    );

    const token = await createToken(account);

    res.status(201).json({
      message: "Registracija organizacije je bila uspešna.",
      organization: result.rows[0],
      ...sessionResponse(token, account)
    });
  } catch (error) {
    console.error("Napaka pri registraciji organizacije:", error.message);

    if (error.code === "23505") {
      return res.status(409).json({
        message: "Račun s tem e-poštnim naslovom že obstaja."
      });
    }

    res.status(500).json({
      message: "Pri registraciji organizacije je prišlo do napake."
    });
  }
});

app.post("/api/auth/login", async (req, res) => {
  const email = typeof req.body.email === "string"
    ? req.body.email.trim().toLowerCase()
    : "";
  const password = req.body.password;

  if (!email || typeof password !== "string" || !password) {
    return res.status(400).json({
      message: "Vnesite e-poštni naslov in geslo."
    });
  }

  try {
    const result = await pool.query(
      `SELECT
         a.id,
         a.email,
         a.role,
         a.password_hash,
         u.first_name,
         u.last_name,
         o.name AS organization_name
       FROM accounts a
       LEFT JOIN users u ON u.account_id = a.id
       LEFT JOIN organizations o ON o.account_id = a.id
       WHERE a.email = $1`,
      [email]
    );

    const row = result.rows[0];
    const passwordMatches = await verifyPasswordOrDummy(
      password,
      row?.password_hash
    );

    if (!row || !passwordMatches) {
      return res.status(401).json({
        message: "Napačen e-poštni naslov ali geslo."
      });
    }

    const account = {
      id: row.id,
      email: row.email,
      role: row.role,
      firstName: row.first_name || undefined,
      lastName: row.last_name || undefined,
      name: row.organization_name || undefined
    };

    const token = await createToken(account);

    return res.status(200).json(sessionResponse(token, account));
  } catch (error) {
    console.error("Napaka pri prijavi:", error.message);

    return res.status(500).json({
      message: "Prijava ni uspela. Poskusite znova."
    });
  }
});

app.get("/api/db-test", async (req, res) => {
  try {
    const result = await pool.query("SELECT NOW()");

    res.json({
      message: "Povezava s PostgreSQL je uspešna.",
      time: result.rows[0].now
    });
  } catch (error) {
    console.error("Napaka PostgreSQL:", error);

    res.status(500).json({
      message: "Napaka pri povezavi s PostgreSQL."
    });
  }
});

app.get(
  "/api/organizer",
  authenticateToken,
  requireRole("ORGANIZER"),
  (req, res) => {
    res.json({
      message: "Dostop do organizatorskega API-ja je dovoljen.",
      user: req.user
    });
  }
);


app.post(
  "/api/events",
  authenticateToken,
  requireRole("ORGANIZER"),
  async (req, res) => {
    const {
      title,
      description,
      location,
      startDate,
      endDate,
      registrationDeadline,
      maxParticipants,
      categoryId
    } = req.body;

    if (
      !title?.trim() ||
      !location?.trim() ||
      !startDate ||
      !endDate ||
      !registrationDeadline ||
      maxParticipants === undefined ||
      categoryId === undefined
    ) {
      return res.status(400).json({
        message: "Izpolnite vsa obvezna polja."
      });
    }

    const start = new Date(startDate);
    const end = new Date(endDate);
    const deadline = new Date(registrationDeadline);
    const now = new Date();

    if (
      isNaN(start.getTime()) ||
      isNaN(end.getTime()) ||
      isNaN(deadline.getTime())
    ) {
      return res.status(400).json({
        message: "Vnesite veljavne datume."
      });
    }

    if (start <= now) {
      return res.status(400).json({
        message: "Datum začetka dogodka mora biti v prihodnosti."
      });
    }

    if (end <= start) {
      return res.status(400).json({
        message: "Datum konca mora biti poznejši od začetka dogodka."
      });
    }

    if (deadline <= now || deadline >= start) {
      return res.status(400).json({
        message: "Rok za prijavo mora biti v prihodnosti in pred začetkom dogodka."
      });
    }

    const participants = Number(maxParticipants);
    const category = Number(categoryId);

    if (
      !Number.isInteger(participants) ||
      participants <= 0
    ) {
      return res.status(400).json({
        message: "Največje število udeležencev mora biti pozitivno celo število."
      });
    }

    if (!Number.isInteger(category) || category <= 0) {
      return res.status(400).json({
        message: "Izberite veljavno kategorijo."
      });
    }

    try {
      const categoryResult = await pool.query(
        "SELECT id FROM categories WHERE id = $1",
        [category]
      );

      if (categoryResult.rows.length === 0) {
        return res.status(400).json({
          message: "Izbrana kategorija ne obstaja."
        });
      }

      const result = await pool.query(
        `INSERT INTO events (
          title,
          description,
          location,
          start_date,
          end_date,
          registration_deadline,
          max_participants,
          status,
          organization_account_id,
          category_id
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, 'DRAFT', $8, $9)
        RETURNING *`,
        [
          title.trim(),
          description?.trim() || null,
          location.trim(),
          start,
          end,
          deadline,
          participants,
          req.user.id,
          category
        ]
      );

      return res.status(201).json({
        message: "Dogodek je bil uspešno ustvarjen.",
        event: result.rows[0]
      });
    } catch (error) {
      console.error("Napaka pri ustvarjanju dogodka:", error);

      return res.status(500).json({
        message: "Pri ustvarjanju dogodka je prišlo do napake."
      });
    }
  }
);



app.post(
  "/api/events/:id/register",
  authenticateToken,
  requireRole("PARTICIPANT"),
  async (req, res) => {
    const eventId = Number(req.params.id);
    const userId = req.user.id;

    if (!Number.isInteger(eventId) || eventId <= 0) {
      return res.status(400).json({
        message: "Neveljaven ID dogodka."
      });
    }

    const client = await pool.connect();
    let transactionStarted = false;

    try {
      await client.query("BEGIN");
      transactionStarted = true;

      const eventResult = await client.query(
        `SELECT
          id,
          status,
          max_participants,
          waitlist_enabled,
          registration_deadline > CURRENT_TIMESTAMP AS registration_open
         FROM events
         WHERE id = $1
         FOR UPDATE`,
        [eventId]
      );

      if (eventResult.rows.length === 0) {
        await client.query("ROLLBACK");
        transactionStarted = false;

        return res.status(404).json({
          message: "Dogodek ne obstaja."
        });
      }

      const event = eventResult.rows[0];

      if (event.status !== "PUBLISHED") {
        await client.query("ROLLBACK");
        transactionStarted = false;

        return res.status(409).json({
          message: "Prijava je mogoča samo na objavljene dogodke."
        });
      }

      if (!event.registration_open) {
        await client.query("ROLLBACK");
        transactionStarted = false;

        return res.status(409).json({
          message: "Rok za prijavo na ta dogodek je že potekel."
        });
      }

      const userResult = await client.query(
        `SELECT account_id
         FROM users
         WHERE account_id = $1`,
        [userId]
      );

      if (userResult.rows.length === 0) {
        await client.query("ROLLBACK");
        transactionStarted = false;

        return res.status(404).json({
          message: "Podatki uporabnika niso najdeni."
        });
      }

      const existingRegistration = await client.query(
        `SELECT id, status
         FROM registrations
         WHERE event_id = $1
           AND user_account_id = $2
           AND status IN ('CONFIRMED', 'WAITLISTED')
         LIMIT 1`,
        [eventId, userId]
      );

      if (existingRegistration.rows.length > 0) {
        await client.query("ROLLBACK");
        transactionStarted = false;

        return res.status(409).json({
          message: "Na ta dogodek ste že prijavljeni.",
          registration: existingRegistration.rows[0]
        });
      }

      const countResult = await client.query(
        `SELECT COUNT(*)::integer AS confirmed_count
         FROM registrations
         WHERE event_id = $1
           AND status = 'CONFIRMED'`,
        [eventId]
      );

      const confirmedCount = countResult.rows[0].confirmed_count;

      let registrationStatus;

      if (confirmedCount < event.max_participants) {
        registrationStatus = "CONFIRMED";
      } else if (event.waitlist_enabled) {
        registrationStatus = "WAITLISTED";
      } else {
        await client.query("ROLLBACK");
        transactionStarted = false;

        return res.status(409).json({
          message: "Dogodek je že poln in čakalni seznam ni omogočen."
        });
      }

      const cancelledRegistration = await client.query(
        `SELECT id
         FROM registrations
         WHERE event_id = $1
           AND user_account_id = $2
           AND status = 'CANCELLED'
         ORDER BY id DESC
         LIMIT 1
         FOR UPDATE`,
        [eventId, userId]
      );

      let result;
      let reactivated = false;

      if (cancelledRegistration.rows.length > 0) {
        // Ponovno aktiviramo obstoječo prijavo.
        result = await client.query(
          `UPDATE registrations
           SET status = $1,
               created_at = CURRENT_TIMESTAMP
           WHERE id = $2
           RETURNING *`,
          [
            registrationStatus,
            cancelledRegistration.rows[0].id
          ]
        );

        reactivated = true;
      } else {
        // Ustvarimo novo prijavo.
        result = await client.query(
          `INSERT INTO registrations (
            event_id,
            user_account_id,
            status
          )
          VALUES ($1, $2, $3)
          RETURNING *`,
          [eventId, userId, registrationStatus]
        );
      }

      await client.query("COMMIT");
      transactionStarted = false;

      let message;

      if (registrationStatus === "CONFIRMED") {
        message = reactivated
          ? "Vaša prijava je bila uspešno ponovno aktivirana."
          : "Uspešno ste se prijavili na dogodek.";
      } else {
        message = reactivated
          ? "Ponovna prijava je bila uspešna. Uvrščeni ste na čakalni seznam."
          : "Dogodek je poln. Uspešno ste se uvrstili na čakalni seznam.";
      }

      return res.status(reactivated ? 200 : 201).json({
        message,
        registration: result.rows[0],
        confirmedCount:
          registrationStatus === "CONFIRMED"
            ? confirmedCount + 1
            : confirmedCount,
        maxParticipants: event.max_participants,
        reactivated
      });
    } catch (error) {
      if (transactionStarted) {
        await client.query("ROLLBACK");
      }

      if (error.code === "23505") {
        return res.status(409).json({
          message: "Na ta dogodek ste že prijavljeni."
        });
      }

      console.error("Napaka pri prijavi na dogodek:", error);

      return res.status(500).json({
        message: "Pri prijavi na dogodek je prišlo do napake."
      });
    } finally {
      client.release();
    }
  }
);


// Prosta mesta dodeli prvim na čakalnem seznamu.
// Kliči samo znotraj transakcije, ki je že zaklenila dogodek.
async function promoteFromWaitlist(client, eventId, maxParticipants) {
  const countResult = await client.query(
    `SELECT COUNT(*)::integer AS confirmed_count
     FROM registrations
     WHERE event_id = $1
       AND status = 'CONFIRMED'`,
    [eventId]
  );

  const freePlaces = maxParticipants - countResult.rows[0].confirmed_count;

  if (freePlaces <= 0) return;

  await client.query(
    `UPDATE registrations
     SET status = 'CONFIRMED'
     WHERE id IN (
       SELECT id
       FROM registrations
       WHERE event_id = $1
         AND status = 'WAITLISTED'
       ORDER BY created_at ASC, id ASC
       LIMIT $2
     )`,
    [eventId, freePlaces]
  );
}

app.patch(
  "/api/events/:id/cancel-registration",
  authenticateToken,
  requireRole("PARTICIPANT"),
  async (req, res) => {
    const eventId = Number(req.params.id);
    const userId = req.user.id;

    if (!Number.isInteger(eventId) || eventId <= 0) {
      return res.status(400).json({
        message: "Neveljaven ID dogodka."
      });
    }

    const client = await pool.connect();
    let transactionStarted = false;

    try {
      await client.query("BEGIN");
      transactionStarted = true;

      // Zaklenemo dogodek, da preprečimo težave
      // pri sočasni prijavi in odpovedi.
      const eventResult = await client.query(
        `SELECT
          id,
          max_participants,
          (status = 'PUBLISHED' AND start_date > CURRENT_TIMESTAMP) AS can_promote
         FROM events
         WHERE id = $1
         FOR UPDATE`,
        [eventId]
      );

      if (eventResult.rows.length === 0) {
        await client.query("ROLLBACK");
        transactionStarted = false;

        return res.status(404).json({
          message: "Dogodek ne obstaja."
        });
      }

      // Poiščemo aktivno prijavo trenutnega uporabnika.
      const registrationResult = await client.query(
        `SELECT id, status
         FROM registrations
         WHERE event_id = $1
           AND user_account_id = $2
           AND status IN ('CONFIRMED', 'WAITLISTED')
         FOR UPDATE`,
        [eventId, userId]
      );

      if (registrationResult.rows.length === 0) {
        await client.query("ROLLBACK");
        transactionStarted = false;

        return res.status(409).json({
          message: "Na ta dogodek nimate aktivne prijave."
        });
      }

      const event = eventResult.rows[0];
      const registration = registrationResult.rows[0];

      const result = await client.query(
        `UPDATE registrations
         SET status = 'CANCELLED'
         WHERE id = $1
         RETURNING *`,
        [registration.id]
      );

      if (registration.status === "CONFIRMED" && event.can_promote) {
        await promoteFromWaitlist(client, eventId, event.max_participants);
      }

      await client.query("COMMIT");
      transactionStarted = false;

      return res.status(200).json({
        message:
          registration.status === "CONFIRMED"
            ? "Prijava je bila uspešno odpovedana. Mesto je sproščeno."
            : "Prijava na čakalni listi je bila uspešno odpovedana.",
        registration: result.rows[0]
      });
    } catch (error) {
      if (transactionStarted) {
        await client.query("ROLLBACK");
      }

      console.error("Napaka pri odpovedi prijave:", error);

      return res.status(500).json({
        message: "Pri odpovedi prijave je prišlo do napake."
      });
    } finally {
      client.release();
    }
  }
);

app.get(
  "/api/events/my",
  authenticateToken,
  requireRole("ORGANIZER"),
  async (req, res) => {
    try {
      const result = await pool.query(
        `SELECT
          events.*,
          categories.name AS category_name
         FROM events
         JOIN categories ON events.category_id = categories.id
         WHERE events.organization_account_id = $1
         ORDER BY events.created_at DESC`,
        [req.user.id]
      );

      return res.status(200).json({
        events: result.rows
      });
    } catch (error) {
      console.error("Napaka pri pridobivanju dogodkov:", error);

      return res.status(500).json({
        message: "Pri pridobivanju dogodkov je prišlo do napake."
      });
    }
  }
);


app.get(
  "/api/events/:id/registrations",
  authenticateToken,
  requireRole("ORGANIZER"),
  async (req, res) => {
    const eventId = Number(req.params.id);

    if (!Number.isInteger(eventId) || eventId <= 0) {
      return res.status(400).json({
        message: "Neveljaven ID dogodka."
      });
    }

    try {
      const eventResult = await pool.query(
        `SELECT id, title, location, organization_account_id
         FROM events
         WHERE id = $1
           AND organization_account_id = $2`,
        [eventId, req.user.id]
      );

      if (eventResult.rows.length === 0) {
        return res.status(404).json({
          message: "Dogodek ne obstaja ali pa ga niste ustvarili vi."
        });
      }

      const registrationsResult = await pool.query(
        `SELECT
          r.id AS registration_id,
          r.status AS registration_status,
          r.created_at AS registration_date,
          u.account_id AS user_account_id,
          u.first_name,
          u.last_name,
          u.email
         FROM registrations r
         JOIN users u
           ON r.user_account_id = u.account_id
         WHERE r.event_id = $1
         ORDER BY r.created_at ASC`,
        [eventId]
      );

      const countResult = await pool.query(
        `SELECT
          COUNT(*) FILTER (WHERE status = 'CONFIRMED')::integer
            AS confirmed_count,
          COUNT(*) FILTER (WHERE status = 'WAITLISTED')::integer
            AS waitlisted_count,
          COUNT(*) FILTER (WHERE status = 'CANCELLED')::integer
            AS cancelled_count
         FROM registrations
         WHERE event_id = $1`,
        [eventId]
      );

      return res.status(200).json({
        event: eventResult.rows[0],
        registrations: registrationsResult.rows,
        counts: countResult.rows[0]
      });
    } catch (error) {
      console.error("Napaka pri pridobivanju prijav na dogodek:", error);

      return res.status(500).json({
        message: "Pri pridobivanju prijav na dogodek je prišlo do napake."
      });
    }
  }
);


app.get(
  "/api/events/:id/registrations/export",
  authenticateToken,
  requireRole("ORGANIZER"),
  async (req, res) => {
    const eventId = Number(req.params.id);

    if (!Number.isInteger(eventId) || eventId <= 0) {
      return res.status(400).json({
        message: "Neveljaven ID dogodka."
      });
    }

    try {
      const eventResult = await pool.query(
        `SELECT id
         FROM events
         WHERE id = $1
           AND organization_account_id = $2`,
        [eventId, req.user.id]
      );

      if (eventResult.rows.length === 0) {
        return res.status(404).json({
          message: "Dogodek ne obstaja ali pa ga niste ustvarili vi."
        });
      }

      const registrationsResult = await pool.query(
        `SELECT
          u.first_name,
          u.last_name,
          u.email,
          r.status AS registration_status,
          r.created_at AS registration_date
         FROM registrations r
         JOIN users u
           ON r.user_account_id = u.account_id
         WHERE r.event_id = $1
         ORDER BY r.created_at ASC, r.id ASC`,
        [eventId]
      );

      const csv = registrationsToCsv(registrationsResult.rows);

      // Datoteka vsebuje osebne podatke, zato naj se ne shranjuje v predpomnilnik.
      res.set("Cache-Control", "no-store");
      res.attachment(`udelezenci-dogodek-${eventId}.csv`);

      return res.status(200).type("text/csv").send(csv);
    } catch (error) {
      console.error("Napaka pri izvozu prijav:", error);

      return res.status(500).json({
        message: "Pri izvozu prijav je prišlo do napake."
      });
    }
  }
);


app.get(
  "/api/registrations/my",
  authenticateToken,
  requireRole("PARTICIPANT"),
  async (req, res) => {
    const userId = req.user.id;

    try {
      const result = await pool.query(
        `SELECT
          r.id AS registration_id,
          r.status AS registration_status,
          r.created_at AS registration_date,
          CASE WHEN r.status = 'WAITLISTED' THEN (
            SELECT COUNT(*)::integer
            FROM registrations w
            WHERE w.event_id = r.event_id
              AND w.status = 'WAITLISTED'
              AND (w.created_at, w.id) <= (r.created_at, r.id)
          ) END AS waitlist_position,
          e.id AS event_id,
          e.title,
          e.description,
          e.location,
          e.start_date,
          e.end_date,
          e.registration_deadline,
          e.max_participants,
          c.name AS category_name,
          o.name AS organization_name
        FROM registrations r
        JOIN events e ON r.event_id = e.id
        JOIN categories c ON e.category_id = c.id
        JOIN organizations o ON e.organization_account_id = o.account_id
        WHERE r.user_account_id = $1
        ORDER BY e.start_date ASC`,
        [userId]
      );

      return res.status(200).json({
        registrations: result.rows
      });
    } catch (error) {
      console.error("Napaka pri pridobivanju lastnih prijav:", error);

      return res.status(500).json({
        message: "Pri pridobivanju prijav je prišlo do napake."
      });
    }
  }
);

app.get("/api/events", async (req, res) => {
  const { search, categoryId, date } = req.query;

  const conditions = ["events.status = 'PUBLISHED'"];
  const values = [];

  if (search && search.trim()) {
    values.push(`%${search.trim()}%`);
    conditions.push(`events.title ILIKE $${values.length}`);
  }

  if (categoryId) {
    const category = Number(categoryId);

    if (!Number.isInteger(category) || category <= 0) {
      return res.status(400).json({
        message: "Neveljavna kategorija."
      });
    }

    values.push(category);
    conditions.push(`events.category_id = $${values.length}`);
  }

  if (date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return res.status(400).json({
        message: "Neveljaven datum."
      });
    }

    values.push(date);
    conditions.push(`events.start_date::date = $${values.length}::date`);
  }

  try {
    const result = await pool.query(
      `SELECT
        events.id,
        events.title,
        events.description,
        events.location,
        events.start_date,
        events.end_date,
        events.registration_deadline,
        events.max_participants,
        events.category_id,
        categories.name AS category_name,
        organizations.name AS organization_name
       FROM events
       JOIN categories ON events.category_id = categories.id
       JOIN organizations
         ON events.organization_account_id = organizations.account_id
       WHERE ${conditions.join(" AND ")}
       ORDER BY events.start_date ASC`,
      values
    );

    return res.status(200).json({
      events: result.rows
    });
  } catch (error) {
    console.error("Napaka pri pridobivanju objavljenih dogodkov:", error);

    return res.status(500).json({
      message: "Pri pridobivanju dogodkov je prišlo do napake."
    });
  }
});

app.patch(
  "/api/events/:id/publish",
  authenticateToken,
  requireRole("ORGANIZER"),
  async (req, res) => {
    const eventId = Number(req.params.id);

    if (!Number.isInteger(eventId) || eventId <= 0) {
      return res.status(400).json({
        message: "Neveljaven ID dogodka."
      });
    }

    try {
      const existingEvent = await pool.query(
        `SELECT id, status
         FROM events
         WHERE id = $1
           AND organization_account_id = $2`,
        [eventId, req.user.id]
      );

      if (existingEvent.rows.length === 0) {
        return res.status(404).json({
          message: "Dogodek ne obstaja ali pa ga niste ustvarili vi."
        });
      }

      if (existingEvent.rows[0].status !== "DRAFT") {
        return res.status(409).json({
          message: "Objaviti je mogoče samo osnutek dogodka."
        });
      }

      const result = await pool.query(
        `UPDATE events
         SET status = 'PUBLISHED'
         WHERE id = $1
           AND organization_account_id = $2
           AND status = 'DRAFT'
         RETURNING *`,
        [eventId, req.user.id]
      );

      return res.status(200).json({
        message: "Dogodek je bil uspešno objavljen.",
        event: result.rows[0]
      });
    } catch (error) {
      console.error("Napaka pri objavi dogodka:", error);

      return res.status(500).json({
        message: "Pri objavi dogodka je prišlo do napake."
      });
    }
  }
);

if (require.main === module) {
  // Brez veljavne skrivnosti za podpisovanje žetonov se strežnik ne zažene.
  getSecret();

  const port = process.env.PORT || 3000;
  app.listen(port, () => {
    console.log(`EventFlow backend deluje na portu ${port}`);
  });
}

module.exports = app;
