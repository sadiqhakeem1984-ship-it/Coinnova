'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createPostgresPool, checkPostgres } = require('./postgres');

async function migrate() {
  const pool = createPostgresPool();
  const schemaPath = path.join(__dirname, 'schema.sql');
  const schema = fs.readFileSync(schemaPath, 'utf8');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', ['coinnova-dnv-schema-v1']);
    await client.query(schema);
    await client.query('COMMIT');
    const connected = await checkPostgres(pool);
    if (!connected) throw new Error('PostgreSQL health check did not return success.');
    process.stdout.write('CoinNova DNV PostgreSQL schema applied and connection verified.\\n');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

if (require.main === module) {
  migrate().catch(error => {
    process.stderr.write('CoinNova DNV migration failed: ' + error.message + '\\n');
    process.exitCode = 1;
  });
}
module.exports = { migrate };
