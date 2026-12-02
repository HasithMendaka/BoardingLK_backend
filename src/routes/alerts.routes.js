const express = require('express');
const alertsController = require('../controllers/alerts.controller');
const authenticate = require('../middleware/auth.middleware');

const router = express.Router();

router.post('/subscribe', alertsController.subscribeAlert);
router.get('/', authenticate, alertsController.getMyAlerts);
router.delete('/:id', authenticate, alertsController.unsubscribeAlert);

module.exports = router;
