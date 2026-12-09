const insightsService = require('../services/studentInsights');
const activityProgress = require('../services/activityProgress');

exports.renderHome = (req, res) => {
  res.render('pages/home', {
    title: 'SkillNexa | Career Intelligence'
  });
};

exports.renderDashboard = async (req, res, next) => {
  const user = req.session.user || { fullName: 'Learner' };

  try {
    const [insights, companion] = await Promise.all([
      insightsService.loadStudentInsights(req.session.userId),
      activityProgress.getProgressSummary(req.session.userId)
    ]);
    return res.render('pages/dashboard', {
      title: 'SkillNexa | Dashboard',
      user,
      profile: insights.profile,
      completion: insights.profileCompletion,
      approvedSkills: insights.approvedSkills,
      resumes: insights.resumes,
      latestAttempt: insights.latestAttempt,
      topRole: insights.topRole,
      gap: insights.gap,
      activeRoadmap: insights.activeRoadmap,
      roadmapProgress: insights.roadmapProgress,
      nextTasks: insights.roadmapTasks.filter((task) => !task.completed).slice(0, 3),
      companionSummary: {
        xp: companion.xp,
        level: activityProgress.getLevel(companion.xp),
        streak: companion.streak,
        achievements: companion.achievements.slice(-3)
      }
    });
  } catch (error) {
    console.error('Dashboard profile lookup failed:', error.message);
    return next(new Error('Unable to load your dashboard right now. Please try again.'));
  }
};
