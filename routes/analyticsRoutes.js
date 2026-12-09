const express = require('express');
const { isAuthenticated } = require('../middleware/auth');
const analyticsController = require('../controllers/analyticsController');

const router = express.Router();
router.use(isAuthenticated);
router.use((req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});
router.get('/', analyticsController.renderAnalytics);

module.exports = router;
