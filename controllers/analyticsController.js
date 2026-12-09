const ProgressSnapshot = require('../models/ProgressSnapshot');
const { getLevel, getProgressSummary, buildDailySeries, toDateKey } = require('../services/activityProgress');
const { loadStudentInsights } = require('../services/studentInsights');

const averageScore = (attempts) => attempts.length
  ? Math.round(attempts.reduce((sum, attempt) => sum + attempt.percentage, 0) / attempts.length)
  : null;

const scoreImprovements = (attempts) => {
  const bySkill = new Map();
  attempts.slice().sort((a, b) => new Date(a.submittedAt) - new Date(b.submittedAt))
    .forEach((attempt) => {
      const key = `${attempt.skill.toLowerCase()}|${attempt.difficulty}`;
      const previous = bySkill.get(key);
      if (previous && attempt.percentage > previous.percentage) {
        bySkill.set(key, {
          skill: attempt.skill,
          previousScore: previous.percentage,
          score: attempt.percentage,
          increase: attempt.percentage - previous.percentage
        });
      } else {
        bySkill.set(key, { skill: attempt.skill, previousScore: previous && previous.previousScore, score: attempt.percentage, increase: 0 });
      }
    });
  return [...bySkill.values()].filter((item) => item.increase > 0);
};

const proficiencyImprovements = (attempts) => {
  const rank = { beginner: 1, intermediate: 2, advanced: 3, expert: 4 };
  const grouped = new Map();
  attempts.slice().sort((a, b) => new Date(a.submittedAt) - new Date(b.submittedAt))
    .forEach((attempt) => {
      const key = `${attempt.skill.toLowerCase()}|${attempt.difficulty}`;
      const history = grouped.get(key) || { skill: attempt.skill, difficulty: attempt.difficulty, first: attempt.proficiencyLevel, latest: attempt.proficiencyLevel };
      history.latest = attempt.proficiencyLevel;
      grouped.set(key, history);
    });
  return [...grouped.values()].filter((item) => rank[item.latest] > rank[item.first]);
};

exports.renderAnalytics = async (req, res, next) => {
  try {
    const userId = req.session.userId;
    const [insights, progress] = await Promise.all([
      loadStudentInsights(userId),
      getProgressSummary(userId)
    ]);
    const overallGap = insights.gap ? insights.gap.overallGap : 0;
    const roleName = insights.gap ? insights.gap.roleName : '';
    const snapshotDate = toDateKey(new Date());
    const previous = await ProgressSnapshot.findOne({
      user: userId,
      snapshotDate: { $lt: snapshotDate },
      roleName
    }).sort({ snapshotDate: -1 }).lean();
    const snapshotData = {
      roleName,
      profileCompletion: insights.profileCompletion,
      assessmentAverage: averageScore(insights.attempts),
      skillGapPercentage: overallGap,
      roadmapCompletion: insights.roadmapProgress
    };
    try {
      await ProgressSnapshot.findOneAndUpdate(
        { user: userId, snapshotDate },
        { $set: snapshotData, $setOnInsert: { user: userId, snapshotDate } },
        { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
      );
    } catch (error) {
      if (error.code !== 11000) throw error;
    }

    const weeklyActivity = buildDailySeries(progress.activities, 7);
    const monthlyActivity = buildDailySeries(progress.activities, 30);
    const weeklyMaximum = Math.max(1, ...weeklyActivity.map((item) => item.count));
    const monthlyMaximum = Math.max(1, ...monthlyActivity.map((item) => item.count));
    const assessmentAverage = averageScore(insights.attempts);
    const gapReduction = previous ? previous.skillGapPercentage - overallGap : null;
    return res.render('pages/analytics', {
      title: 'SkillNexa | Progress Analytics',
      insights,
      progress,
      companionLevel: getLevel(progress.xp),
      weeklyActivity,
      monthlyActivity,
      weeklyMaximum,
      monthlyMaximum,
      assessmentAverage,
      improvements: scoreImprovements(insights.attempts),
      proficiencyImprovements: proficiencyImprovements(insights.attempts),
      gapReduction
    });
  } catch (error) {
    return next(new Error('Unable to load progress analytics right now.'));
  }
};
