const assert = require("node:assert/strict");
const { test } = require("node:test");

const { registrationsToCsv } = require("../csv");

const HEADER = "\uFEFFIme;Priimek;E-pošta;Status;Datum prijave\r\n";

function registration(overrides) {
  return {
    first_name: "Ana",
    last_name: "Novak",
    email: "ana@example.com",
    registration_status: "CONFIRMED",
    registration_date: new Date("2026-12-05T17:30:00Z"),
    ...overrides
  };
}

test("CSV starts with a BOM and a header followed by one line per registration", () => {
  const csv = registrationsToCsv([registration(), registration({ first_name: "Žan" })]);

  assert.equal(
    csv,
    `${HEADER}Ana;Novak;ana@example.com;Potrjena;2026-12-05 18:30\r\n` +
      "Žan;Novak;ana@example.com;Potrjena;2026-12-05 18:30\r\n"
  );
});

test("CSV contains only the header when there are no registrations", () => {
  assert.equal(registrationsToCsv([]), HEADER);
});

test("CSV translates every registration status", () => {
  const csv = registrationsToCsv(
    ["CONFIRMED", "WAITLISTED", "CANCELLED"].map(registration_status =>
      registration({ registration_status })
    )
  );

  const statuses = csv.trimEnd().split("\r\n").slice(1).map(line => line.split(";")[3]);
  assert.deepEqual(statuses, ["Potrjena", "Čakalni seznam", "Odpovedana"]);
});

test("CSV quotes separators, quotation marks and line breaks", () => {
  const csv = registrationsToCsv([
    registration({ first_name: 'Žan; "Žane"', last_name: "Novak\nKos" })
  ]);

  assert.ok(csv.startsWith(`${HEADER}"Žan; ""Žane""";"Novak\nKos";ana@example.com;`));
});

test("CSV neutralizes values that a spreadsheet would run as a formula", () => {
  for (const value of ["=1+1", "+1", "-1", "@SUM(A1)", "\t=1+1"]) {
    const csv = registrationsToCsv([registration({ first_name: value })]);
    assert.ok(csv.startsWith(`${HEADER}'${value};Novak;`), JSON.stringify(value));
  }
});

test("CSV neutralizes a formula that also needs quoting", () => {
  const csv = registrationsToCsv([registration({ first_name: '=HYPERLINK("x";"y")' })]);

  assert.ok(csv.startsWith(`${HEADER}"'=HYPERLINK(""x"";""y"")";Novak;`));
});

test("CSV shows the registration time in the Slovenian time zone in summer", () => {
  const csv = registrationsToCsv([
    registration({ registration_date: new Date("2026-07-05T22:30:00Z") })
  ]);

  assert.ok(csv.endsWith(";2026-07-06 00:30\r\n"));
});
