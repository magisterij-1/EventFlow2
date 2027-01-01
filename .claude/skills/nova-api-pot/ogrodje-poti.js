// Ogrodje za pot organizatorja. Kopiraj v backend/server.js in prilagodi.
app.get(
  "/api/events/:id/primer",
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
        `SELECT id, title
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

      return res.status(200).json({ event: eventResult.rows[0] });
    } catch (error) {
      console.error("Napaka pri <dejanje>:", error);

      return res.status(500).json({
        message: "Pri <dejanje> je prišlo do napake."
      });
    }
  }
);
