const { getLevel, getProgressSummary } = require('../services/activityProgress');
const { loadStudentInsights } = require('../services/studentInsights');
const { buildReadinessReport } = require('../services/readinessReport');

exports.renderReadinessReport = async (req, res, next) => {
  try {
    const userId = req.session.userId;
    const [insights, progress] = await Promise.all([
      loadStudentInsights(userId),
      getProgressSummary(userId)
    ]);
    const report = buildReadinessReport({
      profile: insights.profile,
      profileCompletion: insights.profileCompletion,
      approvedSkills: insights.approvedSkills,
      attempts: insights.attempts,
      roles: insights.roles,
      gap: insights.gap,
      roadmapProgress: insights.roadmapProgress,
      hasRoadmap: !!insights.activeRoadmap
    });
    return res.render('pages/readiness-report', {
      title: 'SkillNexa | Industry Readiness Report',
      report,
      insights,
      progress,
      companionLevel: getLevel(progress.xp),
      generatedAt: new Date()
    });
  } catch (error) {
    return next(new Error('Unable to prepare your readiness report right now.'));
  }
};
