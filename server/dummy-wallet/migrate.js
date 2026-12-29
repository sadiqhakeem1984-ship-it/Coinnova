'use strict';

const fs = require('node:fs');
const path = require('node:path');

const LOCK_KEY = 0x434E4456; // "CNDV"

async function migrateDummyWallet({ pool, schemaPath = path.join(__dirname, 'schema.sql') } = {}) {
  if (!pool || typeof pool.connect !== 'function') throw new TypeError('A PostgreSQL pool is required.');
  const schema = fs.readFileSync(schemaPath, 'utf8');
  if (!schema.trim()) throw new Error('Dummy wallet schema is empty.');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock($1)', [LOCK_KEY]);
    await client.query(schema);
    await client.query('COMMIT');
    return { migrated: true, schema: 'dummy-wallet' };
  } catch (error) {
    try { await client.query('ROLLBACK'); } catch {}
    throw error;
  } finally {
    client.release();
  }
}

if (require.main === module) {
  const { createPostgresPool } = require('../db/postgres');
  const pool = createPostgresPool();
  migrateDummyWallet({ pool })
    .then(result => process.stdout.write(JSON.stringify(result) + '\n'))
    .catch(error => {
      process.stderr.write('Dummy wallet migration failed: ' + error.message + '\n');
      process.exitCode = 1;
    })
    .finally(() => pool.end());
}

module.exports = { migrateDummyWallet, LOCK_KEY };
