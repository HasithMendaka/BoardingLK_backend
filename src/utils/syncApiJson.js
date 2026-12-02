const fs = require('fs');
const path = require('path');
const swaggerSpec = require('../config/swagger');

const API_JSON_PATH = path.resolve(__dirname, '../../API.json');

/**
 * Writes the current OpenAPI specification (swaggerSpec) to BoardingLK_backend/API.json
 * if the file does not exist or its contents have changed.
 * @returns {{ updated: boolean, path: string }}
 */
function syncApiJson() {
  const serialized = `${JSON.stringify(swaggerSpec, null, 2)}\n`;
  const existing = fs.existsSync(API_JSON_PATH)
    ? fs.readFileSync(API_JSON_PATH, 'utf8')
    : null;

  if (existing === serialized) {
    return { updated: false, path: API_JSON_PATH };
  }

  fs.writeFileSync(API_JSON_PATH, serialized, 'utf8');
  return { updated: true, path: API_JSON_PATH };
}

module.exports = syncApiJson;
