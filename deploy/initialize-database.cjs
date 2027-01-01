//da kontejner pripravi podatkovno bazo pred zagonom Expressa. Dockerfile jo izvede ob vsakem zagonu kontejnerja.
const { readFile } = require('node:fs/promises');
const { join } = require('node:path');
const { Client } = require('pg');

async function initializeDatabase() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');

  const schema = await readFile(join(__dirname, 'database', 'schema.sql'), 'utf8');
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  try {
    await client.connect();
    await client.query('BEGIN');
    await client.query("SELECT pg_advisory_xact_lock(hashtext('eventflow-schema'))");
    // Shema ustvari manjkajoče tabele in doda privzete kategorije.
    await client.query(schema);
    await client.query('COMMIT');
  } finally {
    await client.end();
  }
}

initializeDatabase().catch((error) => {
  console.error('Database initialization failed:', error.message);
  process.exitCode = 1;
});
