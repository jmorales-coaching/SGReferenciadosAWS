const { Sequelize } = require('sequelize');
const env = require('./environment');

const databaseUrl = process.env.DATABASE_URL;

const isSupabaseHost = (hostname) =>
  /(^|\.)supabase\.(co|com)$/i.test(hostname);

// Supabase requires SSL. Enable it for production or whenever DATABASE_URL
// points to Supabase, even if NODE_ENV is not set to production on Render.
const getDialectOptions = () => {
  let useSsl = env.nodeEnv === 'production';
  if (databaseUrl) {
    try {
      const { hostname } = new URL(databaseUrl);
      if (isSupabaseHost(hostname)) useSsl = true;
    } catch (_) {
      // Let Sequelize report malformed URLs.
    }
  }
  return useSsl ? { ssl: { rejectUnauthorized: false } } : {};
};

// Serverless (AWS Lambda) connections: keep a tiny pool that is fully released
// while the container is idle, so Supabase/PostgreSQL does not run out of
// connections when many Lambda instances scale in parallel.
const connectionOptions = {
  dialect: 'postgres',
  dialectOptions: getDialectOptions(),
  logging: false,
  pool: { max: 2, min: 0, idle: 0, acquire: 3000 },
  define: { timestamps: true, underscored: true, underscoredAll: true },
};

const sequelize = databaseUrl
  ? new Sequelize(databaseUrl, connectionOptions)
  : new Sequelize(env.db.name, env.db.user, env.db.password, {
      ...connectionOptions,
      host: env.db.host,
      port: env.db.port,
    });

const warnAboutDatabaseUrl = () => {
  if (!databaseUrl) return;
  let parsed;
  try {
    parsed = new URL(databaseUrl);
  } catch (_) {
    return;
  }
  const { hostname, username } = parsed;

  if (/^db\..+\.supabase\.co$/i.test(hostname)) {
    console.warn(
      '[DB] DATABASE_URL points to the direct Supabase host (db.<ref>.supabase.co), ' +
        'which is IPv6-only and usually fails on Render with ENOTFOUND. ' +
        'Use the IPv4 Connection Pooler (Session pooler, port 5432) instead: ' +
        'postgresql://postgres.<project-ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres?sslmode=require'
    );
  } else if (hostname.endsWith('.pooler.supabase.com') && username && !username.includes('.')) {
    console.warn(
      '[DB] Supabase pooler expects the username in the form postgres.<project-ref>; ' +
        'otherwise Postgres responds "Tenant or user not found".'
    );
  }
};

const testConnection = async ({ exitOnFailure = env.nodeEnv !== 'production' } = {}) => {
  warnAboutDatabaseUrl();
  try {
    await sequelize.authenticate();
    console.log('[DB] PostgreSQL connected successfully');
  } catch (error) {
    console.error('[DB] Connection failed:', error.message);
    // Never kill a Lambda container on a transient connection error; let the
    // caller decide and retry on the next request instead.
    if (exitOnFailure) process.exit(1);
    throw error;
  }
};

module.exports = { sequelize, testConnection };
