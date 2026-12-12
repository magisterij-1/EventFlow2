const { randomBytes, scrypt, timingSafeEqual } = require("node:crypto");
const { promisify } = require("node:util");

const josePromise = import("jose");
const scryptAsync = promisify(scrypt);

const TOKEN_ISSUER = "eventflow";
const TOKEN_LIFETIME = "8h";
const KEY_LENGTH = 64;

// Zgoščena vrednost za neobstoječe račune, da prijava traja enako dolgo
// ne glede na to, ali e-poštni naslov obstaja.
const DUMMY_HASH_PROMISE = hashPassword(randomBytes(16).toString("hex"));

function getSecret() {
  const secret = process.env.JWT_SECRET;

  if (!secret || secret.length < 32) {
    throw new Error("JWT_SECRET mora vsebovati vsaj 32 znakov.");
  }

  return new TextEncoder().encode(secret);
}

async function hashPassword(password) {
  const salt = randomBytes(16);
  const hash = await scryptAsync(password, salt, KEY_LENGTH);

  return `scrypt$${salt.toString("base64")}$${hash.toString("base64")}`;
}

async function verifyPassword(password, storedHash) {
  const [algorithm, salt, hash] = (storedHash || "").split("$");

  if (algorithm !== "scrypt" || !salt || !hash) {
    return false;
  }

  const expected = Buffer.from(hash, "base64");
  const actual = await scryptAsync(
    password,
    Buffer.from(salt, "base64"),
    expected.length
  );

  return timingSafeEqual(actual, expected);
}

async function verifyPasswordOrDummy(password, storedHash) {
  if (storedHash) {
    return verifyPassword(password, storedHash);
  }

  await verifyPassword(password, await DUMMY_HASH_PROMISE);
  return false;
}

async function createToken(account) {
  const { SignJWT } = await josePromise;

  return new SignJWT({
    email: account.email,
    role: account.role,
    firstName: account.firstName,
    lastName: account.lastName,
    name: account.name
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(account.id)
    .setIssuer(TOKEN_ISSUER)
    .setIssuedAt()
    .setExpirationTime(TOKEN_LIFETIME)
    .sign(getSecret());
}

async function verifyToken(token) {
  const { jwtVerify } = await josePromise;

  const { payload } = await jwtVerify(token, getSecret(), {
    issuer: TOKEN_ISSUER,
    algorithms: ["HS256"]
  });

  return payload;
}

module.exports = {
  createToken,
  getSecret,
  hashPassword,
  verifyPassword,
  verifyPasswordOrDummy,
  verifyToken
};
