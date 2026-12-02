const app = require('./app');
const env = require('./config/env');
const { testConnection } = require('./config/db');
const syncApiJson = require('./utils/syncApiJson');

async function startServer() {
  const { updated } = syncApiJson();
  if (updated) {
    console.log('[Swagger] Updated API.json');
  }

  try {
    await testConnection();
    console.log(`[DB] Connected to MySQL (${env.DB_HOST}:${env.DB_PORT}/${env.DB_NAME})`);
  } catch (err) {
    console.error(`[DB] MySQL connection check failed: ${err.message}`);
  }

  app.listen(env.PORT, () => {
    console.log(`[Server] BoardingLK API running on http://localhost:${env.PORT} (${env.NODE_ENV})`);
    console.log(`[Swagger] API docs available at http://localhost:${env.PORT}/api-docs`);
  });
}

startServer();
