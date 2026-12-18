require('dotenv').config();
const app = require('./src/app');
const env = require('./src/config/environment');
const { testConnection } = require('./src/config/database');
const logger = require('./src/utils/logger');

if (env.nodeEnv === 'production') {
  // AWS Lambda entry point. The Express app is wrapped by serverless-http and
  // the Sequelize instance is created once at module load (outside the handler)
  // so warm invocations reuse the same connection pool.
  const serverless = require('serverless-http');

  module.exports.handler = serverless(app, {
    binary: [
      'image/*',
      'application/pdf',
      'application/octet-stream',
      'multipart/form-data',
    ],
  });

  // Warm up the database on cold start without blocking the first request.
  // Failures are logged and retried by Sequelize on the next query.
  testConnection().catch((err) => {
    logger.error('Database warm-up failed', { error: err.message });
  });
} else {
  const start = async () => {
    await testConnection();

    app.listen(env.port, () => {
      logger.info(`Server running on port ${env.port} [${env.nodeEnv}]`);
    });
  };

  start().catch((err) => {
    logger.error('Failed to start server', { error: err.message });
    process.exit(1);
  });
}
