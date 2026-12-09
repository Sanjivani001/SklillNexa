const express = require('express');
const { isAuthenticated } = require('../middleware/auth');
const careerController = require('../controllers/careerIntelligenceController');

const router = express.Router();
router.use(isAuthenticated);
router.get('/careers', careerController.renderRecommendations);
router.post('/careers/generate', careerController.generateRecommendations);
router.get('/skill-gap', careerController.renderSkillGap);
router.get('/roadmap', careerController.renderRoadmap);
router.post('/roadmap/select', careerController.selectRoadmapRole);
router.post('/roadmap/:roadmapId/tasks/:taskId', careerController.updateRoadmapTask);

module.exports = router;
