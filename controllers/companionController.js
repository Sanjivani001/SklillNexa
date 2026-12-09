const { loadStudentInsights } = require('../services/studentInsights');
const { getLevel, getProgressSummary } = require('../services/activityProgress');
const { buildPandaReply } = require('../services/nexaPanda');
const CompanionSettings = require('../models/CompanionSettings');

const getCompanion = async (userId) => {
  const [insights, progress] = await Promise.all([
    loadStudentInsights(userId),
    getProgressSummary(userId)
  ]);
  const nextTask = insights.roadmapTasks.find((task) => !task.completed);
  return {
    insights,
    progress,
    context: {
      name: insights.profile && insights.profile.fullName,
      profileCompletion: insights.profileCompletion,
      skillCount: insights.skills.length,
      skills: insights.skills.map((skill) => skill.name),
      assessmentCount: insights.attempts.length,
      latestAttempt: insights.latestAttempt,
      topRole: insights.topRole,
      gap: insights.gap,
      nextTask: nextTask ? nextTask.title : '',
      academicSummary: insights.profile
        ? [insights.profile.degree, insights.profile.fieldOfStudy, insights.profile.institution].filter(Boolean).join(' · ')
        : '',
      projects: insights.profile ? insights.profile.projects.map((project) => project.title) : [],
      certifications: insights.profile
        ? insights.profile.certifications.map((certificate) => certificate.certificateName)
        : [],
      resumeCount: insights.resumes.length,
      extractedResumeCount: insights.resumes.filter((resume) => resume.extractionStatus === 'extracted').length,
      xp: progress.xp,
      streak: progress.streak
    }
  };
};

exports.getSummary = async (req, res, next) => {
  try {
    const { insights, progress, context } = await getCompanion(req.session.userId);
    return res.json({
      xp: progress.xp,
      level: getLevel(progress.xp),
      energy: progress.energy,
      streak: progress.streak,
      achievements: progress.achievements.slice(-3),
      settings: {
        reducedMotion: progress.settings.reducedMotion,
        pauseAnimations: progress.settings.pauseAnimations,
        muteSound: progress.settings.muteSound,
        disableReminders: progress.settings.disableReminders
      },
      reminder: !progress.settings.disableReminders && context.nextTask
        ? `Your next roadmap step is “${context.nextTask}”. No pressure—one small step is enough.`
        : '',
      profileCompletion: insights.profileCompletion,
      assessmentCount: insights.attempts.length
    });
  } catch (error) {
    return next(new Error('Unable to load NexaPanda right now.'));
  }
};

exports.chat = async (req, res, next) => {
  const message = req.body && req.body.message;
  if (typeof message !== 'string' || !message.trim() || message.length > 500) {
    return res.status(400).json({ error: 'Enter a message of 1 to 500 characters.' });
  }
  try {
    const { context } = await getCompanion(req.session.userId);
    const response = buildPandaReply(message, context);
    return res.json(response);
  } catch (error) {
    return next(new Error('Unable to answer with your saved SkillNexa data right now.'));
  }
};

exports.updateSettings = async (req, res, next) => {
  const fields = ['reducedMotion', 'pauseAnimations', 'muteSound', 'disableReminders'];
  const submitted = req.body || {};
  const updates = {};
  fields.forEach((field) => {
    if (submitted[field] === true || submitted[field] === 'true') updates[field] = true;
    else if (submitted[field] === false || submitted[field] === 'false') updates[field] = false;
  });
  if (!Object.keys(updates).length) {
    return res.status(400).json({ error: 'Choose at least one valid companion setting.' });
  }
  try {
    const settings = await CompanionSettings.findOneAndUpdate(
      { user: req.session.userId },
      { $set: updates, $setOnInsert: { user: req.session.userId } },
      { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
    );
    return res.json({
      reducedMotion: settings.reducedMotion,
      pauseAnimations: settings.pauseAnimations,
      muteSound: settings.muteSound,
      disableReminders: settings.disableReminders
    });
  } catch (error) {
    return next(new Error('Unable to save NexaPanda settings right now.'));
  }
};
