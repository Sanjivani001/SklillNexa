const StudentActivity = require('../models/StudentActivity');
const CompanionSettings = require('../models/CompanionSettings');
const AssessmentAttempt = require('../models/AssessmentAttempt');
const LearningRoadmap = require('../models/LearningRoadmap');

const toDateKey = (date) => new Date(date).toISOString().slice(0, 10);

const recordActivity = async ({
  userId,
  eventKey,
  activityType,
  label,
  xp,
  occurredAt = new Date(),
  metadata = {}
}) => {
  try {
    const activity = await StudentActivity.create({
      user: userId,
      eventKey,
      activityType,
      label,
      xp,
      occurredAt,
      activityDate: toDateKey(occurredAt),
      metadata
    });
    return { created: true, activity };
  } catch (error) {
    if (error.code === 11000) {
      return { created: false, activity: null };
    }
    throw error;
  }
};

const syncActivities = async (userId) => {
  const [attempts, roadmaps] = await Promise.all([
    AssessmentAttempt.find({ user: userId, status: 'submitted' })
      .select('_id skill percentage submittedAt').lean(),
    LearningRoadmap.find({ user: userId })
      .select('targetRole tasks').lean()
  ]);
  const activityWrites = [];

  attempts.forEach((attempt) => {
    if (!attempt.submittedAt) return;
    activityWrites.push(recordActivity({
      userId,
      eventKey: `assessment:${attempt._id}`,
      activityType: 'assessment_completed',
      label: `${attempt.skill} assessment`,
      xp: 25,
      occurredAt: attempt.submittedAt,
      metadata: { skill: attempt.skill, score: attempt.percentage }
    }));
  });

  roadmaps.forEach((roadmap) => {
    (roadmap.tasks || []).forEach((task) => {
      if (!task.completed || !task.completedAt || !task._id) return;
      activityWrites.push(recordActivity({
        userId,
        eventKey: `roadmap:${roadmap._id}:task:${task._id}`,
        activityType: 'roadmap_task_completed',
        label: task.title,
        xp: 10,
        occurredAt: task.completedAt,
        metadata: { role: roadmap.targetRole, taskTitle: task.title }
      }));
    });
  });
  await Promise.all(activityWrites);
};

const getUniqueDays = (activities) => [...new Set(
  activities.map((activity) => activity.activityDate)
)].sort();

const getStreaks = (dateKeys, today = toDateKey(new Date())) => {
  const dateSet = new Set(dateKeys);
  let longest = 0;
  let run = 0;
  let previous = null;
  dateKeys.forEach((dateKey) => {
    const date = new Date(`${dateKey}T00:00:00.000Z`);
    const previousDate = previous ? new Date(`${previous}T00:00:00.000Z`) : null;
    run = previousDate && date.getTime() - previousDate.getTime() === 86400000 ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = dateKey;
  });

  const yesterday = toDateKey(new Date(new Date(`${today}T00:00:00.000Z`).getTime() - 86400000));
  let current = 0;
  let cursor = dateSet.has(today) ? today : dateSet.has(yesterday) ? yesterday : null;
  while (cursor && dateSet.has(cursor)) {
    current += 1;
    cursor = toDateKey(new Date(new Date(`${cursor}T00:00:00.000Z`).getTime() - 86400000));
  }
  return { current, longest };
};

const getAchievements = (activities, xp, streaks) => {
  const assessments = activities.filter((activity) => activity.activityType === 'assessment_completed');
  const tasks = activities.filter((activity) => activity.activityType === 'roadmap_task_completed');
  const earned = [];
  if (assessments.length) earned.push({ id: 'first-assessment', name: 'First Assessment', detail: 'Completed your first skill assessment.' });
  if (tasks.length) earned.push({ id: 'first-task', name: 'First Roadmap Step', detail: 'Completed a learning roadmap task.' });
  if (assessments.some((activity) => activity.metadata && activity.metadata.score >= 85)) {
    earned.push({ id: 'assessment-ace', name: 'Assessment Ace', detail: 'Scored 85% or higher on an assessment.' });
  }
  if (streaks.longest >= 3) earned.push({ id: 'three-day-streak', name: 'Three-Day Streak', detail: 'Learned on three consecutive days.' });
  if (streaks.longest >= 7) earned.push({ id: 'seven-day-streak', name: 'Week of Learning', detail: 'Learned on seven consecutive days.' });
  if (xp >= 100) earned.push({ id: 'century-xp', name: 'Century XP', detail: 'Earned at least 100 XP.' });
  if (xp >= 500) earned.push({ id: 'five-hundred-xp', name: 'Learning Champion', detail: 'Earned at least 500 XP.' });
  return earned;
};

const ensureSettings = async (userId) => CompanionSettings.findOneAndUpdate(
  { user: userId },
  { $setOnInsert: { user: userId } },
  { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
);

const getProgressSummary = async (userId) => {
  await syncActivities(userId);
  const [activities, settings] = await Promise.all([
    StudentActivity.find({ user: userId }).sort({ occurredAt: -1 }).lean(),
    ensureSettings(userId)
  ]);
  const xp = activities.reduce((total, activity) => total + activity.xp, 0);
  const days = getUniqueDays(activities);
  const streaks = getStreaks(days);
  const today = toDateKey(new Date());
  const todayCount = activities.filter((activity) => activity.activityDate === today).length;
  const energy = Math.max(0, Math.min(100, 45 + todayCount * 15));
  return {
    activities,
    xp,
    streak: streaks.current,
    longestStreak: streaks.longest,
    energy,
    achievements: getAchievements(activities, xp, streaks),
    settings
  };
};

const buildDailySeries = (activities, days, now = new Date()) => (
  Array.from({ length: days }, (_, index) => {
    const date = new Date(now);
    date.setUTCHours(0, 0, 0, 0);
    date.setUTCDate(date.getUTCDate() - (days - index - 1));
    const dateKey = toDateKey(date);
    return {
      dateKey,
      label: date.toLocaleDateString('en-US', { timeZone: 'UTC', ...(days === 7 ? { weekday: 'short' } : { day: 'numeric' }) }),
      count: activities.filter((activity) => activity.activityDate === dateKey).length
    };
  })
);

const getLevel = (xp) => {
  const levels = [
    { name: 'Baby', minXp: 0 },
    { name: 'Curious', minXp: 50 },
    { name: 'Smart', minXp: 150 },
    { name: 'Strong', minXp: 350 },
    { name: 'Genius', minXp: 700 },
    { name: 'Legendary', minXp: 1200 }
  ];
  return [...levels].reverse().find((level) => xp >= level.minXp);
};

module.exports = {
  buildDailySeries,
  getAchievements,
  getLevel,
  getProgressSummary,
  getStreaks,
  recordActivity,
  syncActivities,
  toDateKey
};
