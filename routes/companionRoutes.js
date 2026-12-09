const express = require('express');
const { isAuthenticated } = require('../middleware/auth');
const companionController = require('../controllers/companionController');

const router = express.Router();
router.use(isAuthenticated);
router.use((req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});
router.get('/', companionController.getSummary);
router.post('/chat', companionController.chat);
router.post('/settings', companionController.updateSettings);

module.exports = router;
