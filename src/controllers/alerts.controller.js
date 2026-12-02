const { sendNotImplemented } = require('../utils/apiResponse');

const subscribeAlert = (_req, res) => sendNotImplemented(res, 'POST /api/alerts/subscribe');
const getMyAlerts = (_req, res) => sendNotImplemented(res, 'GET /api/alerts');
const unsubscribeAlert = (_req, res) => sendNotImplemented(res, 'DELETE /api/alerts/:id');

module.exports = {
  subscribeAlert,
  getMyAlerts,
  unsubscribeAlert,
};
