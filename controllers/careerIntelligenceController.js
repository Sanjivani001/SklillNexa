const mongoose = require('mongoose');
const StudentProfile = require('../models/StudentProfile');
const AssessmentAttempt = require('../models/AssessmentAttempt');
const CareerRecommendation = require('../models/CareerRecommendation');
const LearningRoadmap = require('../models/LearningRoadmap');
const { careerRoles, recommendRoles, buildSkillGap } = require('../services/careerEngine');
const { buildRoadmapTasks } = require('../services/roadmapEngine');
const { recordActivity } = require('../services/activityProgress');

const validObjectId = (value) => typeof value === 'string' && mongoose.Types.ObjectId.isValid(value);

const getOwnedProfile = (userId) => StudentProfile.findOne({ user: userId });

exports.renderRecommendations = async (req, res, next) => {
  try {
    const userId = req.session.userId;
    const [profile, attempts, snapshot] = await Promise.all([
      getOwnedProfile(userId),
      AssessmentAttempt.find({ user: userId, status: 'submitted' }).sort({ submittedAt: -1 }).lean(),
      CareerRecommendation.findOne({ user: userId })
    ]);
    const roles = recommendRoles(profile || { skills: [] }, attempts);
    return res.render('pages/career-recommendations', {
      title: 'SkillNexa | Career Recommendations',
      roles,
      profile: profile || null,
      generatedAt: snapshot ? snapshot.generatedAt : null,
      generated: req.query.generated === '1'
    });
  } catch (error) {
    return next(new Error('Unable to load career recommendations right now.'));
  }
};

exports.generateRecommendations = async (req, res, next) => {
  try {
    const userId = req.session.userId;
    const [profile, attempts] = await Promise.all([
      getOwnedProfile(userId),
      AssessmentAttempt.find({ user: userId, status: 'submitted' }).sort({ submittedAt: -1 }).lean()
    ]);
    const roles = recommendRoles(profile || { skills: [] }, attempts);
    await CareerRecommendation.findOneAndUpdate(
      { user: userId },
      { $set: { roles, algorithmVersion: 'rule-v1', generatedAt: new Date() } },
      { upsert: true, new: true, runValidators: true }
    );
    return res.redirect('/careers?generated=1');
  } catch (error) {
    return next(new Error('Unable to generate career recommendations right now.'));
  }
};

exports.renderSkillGap = async (req, res, next) => {
  try {
    const userId = req.session.userId;
    const [profile, attempts, snapshot] = await Promise.all([
      getOwnedProfile(userId),
      AssessmentAttempt.find({ user: userId, status: 'submitted' }).sort({ submittedAt: -1 }).lean(),
      CareerRecommendation.findOne({ user: userId })
    ]);
    const requestedRole = String(req.query.role || '');
    const topRole = recommendRoles(profile || { skills: [] }, attempts)[0].roleName;
    const roleName = careerRoles().includes(requestedRole) ? requestedRole : topRole;
    const gap = buildSkillGap(profile || { skills: [] }, attempts, roleName);
    return res.render('pages/skill-gap', {
      title: 'SkillNexa | Skill Gap Analysis',
      roleName,
      careerRoles: careerRoles(),
      gap
    });
  } catch (error) {
    return next(new Error('Unable to load skill gap analysis right now.'));
  }
};

exports.renderRoadmap = async (req, res, next) => {
  try {
    const userId = req.session.userId;
    const [profile, attempts, snapshot, roadmaps] = await Promise.all([
      getOwnedProfile(userId),
      AssessmentAttempt.find({ user: userId, status: 'submitted' }).sort({ submittedAt: -1 }).lean(),
      CareerRecommendation.findOne({ user: userId }),
      LearningRoadmap.find({ user: userId }).sort({ updatedAt: -1 }).lean()
    ]);
    const requestedRole = String(req.query.role || '');
    const topRole = recommendRoles(profile || { skills: [] }, attempts)[0].roleName;
    const targetRole = careerRoles().includes(requestedRole)
      ? requestedRole
      : (roadmaps[0] ? roadmaps[0].targetRole : topRole);
    let roadmap = roadmaps.find((item) => item.targetRole === targetRole) || null;

    if (!roadmap) {
      const gap = buildSkillGap(profile || { skills: [] }, attempts, targetRole);
      const tasks = buildRoadmapTasks(targetRole, gap);
      roadmap = await LearningRoadmap.create({ user: userId, targetRole, tasks });
    } else {
      const gap = buildSkillGap(profile || { skills: [] }, attempts, targetRole);
      const generatedTasks = buildRoadmapTasks(targetRole, gap);
      const existingTitles = new Set(roadmap.tasks.map((task) => task.title));
      const additions = generatedTasks.filter((task) => !existingTitles.has(task.title));
      if (additions.length) {
        roadmap.tasks.push(...additions);
        await roadmap.save();
      }
    }

    const total = roadmap.tasks.length;
    const completed = roadmap.tasks.filter((task) => task.completed).length;
    roadmap.progressPercentage = total ? Math.round((completed / total) * 100) : 0;
    roadmap.recalculatedAt = new Date();
    await LearningRoadmap.updateOne(
      { _id: roadmap._id, user: userId },
      { $set: { progressPercentage: roadmap.progressPercentage, recalculatedAt: roadmap.recalculatedAt } }
    );
    return res.render('pages/roadmap', {
      title: 'SkillNexa | Learning Roadmap',
      careerRoles: careerRoles(),
      targetRole,
      roadmap,
      successMessage: req.query.updated === '1' ? 'Roadmap task status updated.' : ''
    });
  } catch (error) {
    return next(new Error('Unable to load the learning roadmap right now.'));
  }
};

exports.selectRoadmapRole = async (req, res, next) => {
  const targetRole = String(req.body.targetRole || '');
  if (!careerRoles().includes(targetRole)) return res.redirect('/roadmap');
  return res.redirect(`/roadmap?role=${encodeURIComponent(targetRole)}`);
};

exports.updateRoadmapTask = async (req, res, next) => {
  try {
    const roadmapId = req.params.roadmapId;
    const taskId = req.params.taskId;
    if (!validObjectId(roadmapId) || !validObjectId(taskId)) {
      return res.status(404).render('errors/404', {
        title: 'SkillNexa | Not Found',
        statusCode: 404,
        message: 'The roadmap task was not found.'
      });
    }

    const roadmap = await LearningRoadmap.findOne({ _id: roadmapId, user: req.session.userId });
    if (!roadmap) {
      return res.status(404).render('errors/404', {
        title: 'SkillNexa | Not Found',
        statusCode: 404,
        message: 'The roadmap was not found.'
      });
    }

    const task = roadmap.tasks.id(taskId);
    if (!task) {
      return res.status(404).render('errors/404', {
        title: 'SkillNexa | Not Found',
        statusCode: 404,
        message: 'The roadmap task was not found.'
      });
    }

    const completed = req.body.completed === 'true';
    const newlyCompleted = completed && !task.completed;
    task.completed = completed;
    task.completedAt = completed ? new Date() : undefined;
    roadmap.progressPercentage = roadmap.tasks.length
      ? Math.round((roadmap.tasks.filter((item) => item.completed).length / roadmap.tasks.length) * 100)
      : 0;
    roadmap.recalculatedAt = new Date();
    await roadmap.save();
    if (newlyCompleted) {
      await recordActivity({
        userId: req.session.userId,
        eventKey: `roadmap:${roadmap._id}:task:${task._id}`,
        activityType: 'roadmap_task_completed',
        label: task.title,
        xp: 10,
        occurredAt: task.completedAt,
        metadata: { role: roadmap.targetRole, taskTitle: task.title }
      });
    }
    return res.redirect(`/roadmap?role=${encodeURIComponent(roadmap.targetRole)}&updated=1${newlyCompleted ? '&celebration=task' : ''}`);
  } catch (error) {
    return next(new Error('Unable to update the roadmap task right now.'));
  }
};
