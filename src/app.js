const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const swaggerUi = require('swagger-ui-express');

const swaggerSpec = require('./config/swagger');
const apiRoutes = require('./routes');
const errorHandler = require('./middleware/error.middleware');
const { sendSuccess, sendError } = require('./utils/apiResponse');

const app = express();

// Security & CORS middleware
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);
app.use(cors());

// Body parsers
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// Reject non-object JSON bodies (e.g. arrays or primitives) consistently
app.use((req, res, next) => {
  if (
    req.is('application/json') &&
    req.body !== undefined &&
    (req.body === null || typeof req.body !== 'object' || Array.isArray(req.body))
  ) {
    return sendError(res, 400, 'Request body must be a JSON object.');
  }
  return next();
});

// Static file serving for uploaded room images
app.use('/uploads', express.static(path.resolve(__dirname, '../uploads')));

// Root info endpoint
app.get('/', (_req, res) => {
  return sendSuccess(
    res,
    200,
    {
      name: 'BoardingLK Backend API',
      health: '/api/health',
      docs: '/api-docs',
      openapi_json: '/api-docs.json',
    },
    'BoardingLK API is running'
  );
});

// Swagger OpenAPI documentation
app.get('/api-docs.json', (_req, res) => {
  res.json(swaggerSpec);
});
app.use(
  '/api-docs',
  (_req, res, next) => {
    res.removeHeader('Content-Security-Policy');
    next();
  },
  swaggerUi.serve,
  swaggerUi.setup(swaggerSpec, {
    explorer: true,
    customSiteTitle: 'BoardingLK API Docs',
  })
);

// API routes
app.use('/api', apiRoutes);

// 404 fallback
app.use((req, res) => {
  return sendError(res, 404, `Route not found: ${req.method} ${req.originalUrl}`);
});

// Global error handler
app.use(errorHandler);

module.exports = app;
