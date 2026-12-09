const express = require('express');
const { isAuthenticated } = require('../middleware/auth');
const readinessController = require('../controllers/readinessController');

const router = express.Router();
router.use(isAuthenticated);
router.use((req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});
router.get('/', readinessController.renderReadinessReport);

module.exports = router;
