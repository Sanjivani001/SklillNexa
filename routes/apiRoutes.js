const express = require('express');
const { healthCheck, dbStatus } = require('../controllers/apiController');

const router = express.Router();

router.get('/health', healthCheck);
router.get('/db-status', dbStatus);

module.exports = router;
