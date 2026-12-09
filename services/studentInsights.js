const StudentProfile = require('../models/StudentProfile');
const AssessmentAttempt = require('../models/AssessmentAttempt');
const CareerRecommendation = require('../models/CareerRecommendation');
const LearningRoadmap = require('../models/LearningRoadmap');
const Resume = require('../models/Resume');
const { calculateProfileCompletion } = require('./profileCompletion');
const { recommendRoles, buildSkillGap } = require('./careerEngine');

const normalize = (value) => String(value || '').trim().toLowerCase();

const loadStudentInsights = async (userId) => {
  const [profile, attempts, resumes, roadmaps, recommendation] = await Promise.all([
    StudentProfile.findOne({ user: userId }),
    AssessmentAttempt.find({ user: userId, status: 'submitted' }).sort({ submittedAt: -1 }).lean(),
    Resume.find({ user: userId })
      .select('originalFilename uploadedAt processingStatus extractionStatus skillExtraction.extractedSkills')
      .sort({ uploadedAt: -1 }).lean(),
    LearningRoadmap.find({ user: userId }).sort({ updatedAt: -1 }).lean(),
    CareerRecommendation.findOne({ user: userId }).lean()
  ]);
  const skills = profile ? profile.skills : [];
  const approvedSkills = skills.filter((skill) => (
    skill.source === 'resume_approved'
  ));
  const roles = recommendRoles(profile || { skills: [] }, attempts);
  const topRole = roles[0] || null;
  const gap = topRole ? buildSkillGap(profile || { skills: [] }, attempts, topRole.roleName) : null;
  const activeRoadmap = roadmaps[0] || null;
  const roadmapTasks = activeRoadmap ? activeRoadmap.tasks : [];
  const completedTasks = roadmapTasks.filter((task) => task.completed).length;

  return {
    profile,
    profileCompletion: calculateProfileCompletion(profile),
    skills,
    approvedSkills,
    resumes,
    attempts,
    latestAttempt: attempts[0] || null,
    recommendation,
    roles,
    topRole,
    gap,
    roadmaps,
    activeRoadmap,
    roadmapTasks,
    completedTasks,
    roadmapProgress: roadmapTasks.length
      ? Math.round((completedTasks / roadmapTasks.length) * 100)
      : 0
  };
};

module.exports = { loadStudentInsights };
