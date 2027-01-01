// Oznaka BOM in podpičje poskrbita, da slovenski Excel pravilno prikaže
// šumnike in stolpce.
const BOM = "\uFEFF";
const SEPARATOR = ";";
const LINE_END = "\r\n";

const HEADER = ["Ime", "Priimek", "E-pošta", "Status", "Datum prijave"];

const STATUS_LABELS = {
  CONFIRMED: "Potrjena",
  WAITLISTED: "Čakalni seznam",
  CANCELLED: "Odpovedana"
};

// Švedski zapis datuma je oblike LLLL-MM-DD HH:mm.
const dateFormat = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Ljubljana",
  dateStyle: "short",
  timeStyle: "short"
});

function escapeValue(value) {
  let text = String(value ?? "");

  // Opuščaj prepreči, da bi preglednica vrednost izvedla kot formulo.
  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }

  return /[;"\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function toLine(values) {
  return values.map(escapeValue).join(SEPARATOR) + LINE_END;
}

function registrationsToCsv(registrations) {
  const lines = registrations.map(registration => toLine([
    registration.first_name,
    registration.last_name,
    registration.email,
    STATUS_LABELS[registration.registration_status],
    dateFormat.format(registration.registration_date)
  ]));

  return BOM + toLine(HEADER) + lines.join("");
}

module.exports = { registrationsToCsv };
