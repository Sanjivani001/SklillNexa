const express = require('express');
const { isAuthenticated } = require('../middleware/auth');
const assessmentController = require('../controllers/assessmentController');

const router = express.Router();
router.use(isAuthenticated);
router.get('/assessments', assessmentController.renderAssessments);
router.post('/assessments/start', assessmentController.startAssessment);
router.get('/assessments/:attemptId', assessmentController.renderAttempt);
router.post('/assessments/:attemptId/submit', assessmentController.submitAttempt);

module.exports = router;
