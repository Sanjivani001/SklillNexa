const mongoose = require('mongoose');
const AssessmentAttempt = require('../models/AssessmentAttempt');
const StudentProfile = require('../models/StudentProfile');
const User = require('../models/User');
const { recordActivity } = require('../services/activityProgress');
const { canonicalSkills } = require('../services/questionBank');
const { getQuestionSet } = require('../services/questionBank');
const getLatestAttempt = async (filter) => {
  const query = AssessmentAttempt.findOne(filter);
  return query && typeof query.sort === 'function' ? query.sort({ submittedAt: -1 }).lean() : query;
};
const { QUESTION_COUNTS, recommendedQuestionCount, generateQuestions, scoreAttempt } = require('../services/assessmentEngine');

const validObjectId = (value) => typeof value === 'string' && /^[0-9a-f]{24}$/i.test(value) && mongoose.Types.ObjectId.isValid(value);

exports.renderAssessments = async (req, res, next) => {
  try {
    const profile = await StudentProfile.findOne({ user: req.session.userId });
    const attempts = await AssessmentAttempt.find({ user: req.session.userId }).sort({ startedAt: -1 }).limit(30).lean();
    const recommendations = {};
    for (const skill of canonicalSkills) {
      for (const difficulty of ['beginner', 'intermediate', 'advanced']) {
        const latest = await AssessmentAttempt.findOne({ user: req.session.userId, skill, difficulty, status: 'submitted' }).sort({ submittedAt: -1 }).lean();
        recommendations[`${skill}|${difficulty}`] = {
          count: recommendedQuestionCount(latest),
          available: getQuestionSet(skill, difficulty, 100).length
        };
      }
    }
    return res.render('pages/assessments', {
      title: 'SkillNexa | Assessments',
      canonicalSkills,
      profileSkills: profile ? profile.skills : [],
      attempts,
      recommendations,
      questionCounts: QUESTION_COUNTS,
      successMessage: req.query.submitted === '1' ? 'Assessment submitted. Your result and proficiency update are saved.' : ''
    });
  } catch (error) {
    return next(new Error('Unable to load assessments right now.'));
  }
};

exports.startAssessment = async (req, res, next) => {
  try {
    const skill = String(req.body.skill || '').trim();
    const difficulty = String(req.body.difficulty || 'beginner');
    const timedMinutes = Number(req.body.timedMinutes || 0);
    if (!canonicalSkills.includes(skill) || !['beginner','intermediate','advanced'].includes(difficulty) || ![0,10,15,30].includes(timedMinutes)) {
      return res.redirect('/assessments');
    }
    const latest = await getLatestAttempt({ user: req.session.userId, skill, difficulty, status: 'submitted' });
    const requestedCount = recommendedQuestionCount(latest);
    const questions = generateQuestions(skill, difficulty, requestedCount);
    if (!questions.length) return res.redirect('/assessments');
    const category = ['communication skills'].includes(skill) ? 'soft' : 'technical';
    const attempt = await AssessmentAttempt.create({
      user: req.session.userId,
      skill,
      category,
      difficulty,
      timedMinutes,
      requestedQuestionCount: requestedCount,
      questions,
      status: 'started'
    });
    if (questions.length < requestedCount) return res.redirect(`/assessments/${attempt._id}?available=${questions.length}&requested=${requestedCount}`);
    return res.redirect(`/assessments/${attempt._id}`);
  } catch (error) {
    return next(new Error('Unable to start the assessment right now.'));
  }
};

exports.renderAttempt = async (req, res, next) => {
  if (!validObjectId(req.params.attemptId)) {
    return res.status(404).render('errors/404', { title: 'SkillNexa | Not Found', statusCode: 404, message: 'The assessment was not found.' });
  }
  try {
    const attempt = await AssessmentAttempt.findOne({ _id: req.params.attemptId, user: req.session.userId }).lean();
    if (!attempt) return res.status(404).render('errors/404', { title: 'SkillNexa | Not Found', statusCode: 404, message: 'The assessment was not found.' });
    return res.render('pages/assessment-attempt', { title: 'SkillNexa | Assessment', attempt });
  } catch (error) {
    return next(new Error('Unable to load the assessment right now.'));
  }
};

exports.submitAttempt = async (req, res, next) => {
  if (!validObjectId(req.params.attemptId)) {
    return res.status(404).render('errors/404', { title: 'SkillNexa | Not Found', statusCode: 404, message: 'The assessment was not found.' });
  }
  try {
    const attempt = await AssessmentAttempt.findOne({ _id: req.params.attemptId, user: req.session.userId });
    if (!attempt) return res.status(404).render('errors/404', { title: 'SkillNexa | Not Found', statusCode: 404, message: 'The assessment was not found.' });
    if (attempt.status === 'submitted') {
      await applyAssessmentResult(attempt, req.session);
      await awardAssessmentActivity(req.session.userId, attempt);
      return res.redirect(`/assessments/${attempt._id}`);
    }

    const expired = attempt.timedMinutes > 0
      && Date.now() > attempt.startedAt.getTime() + attempt.timedMinutes * 60 * 1000;
    const answers = (expired ? [] : attempt.questions).map((question) => {
      const raw = req.body[`answer_${question.id}`];
      const selectedOption = raw === undefined ? -1 : Number(raw);
      return { questionId: question.id, selectedOption: Number.isInteger(selectedOption) && selectedOption >= 0 && selectedOption <= 3 ? selectedOption : -1 };
    }).filter((answer) => answer.selectedOption >= 0);

    const scored = scoreAttempt(attempt.questions, answers);
    attempt.answers = answers;
    attempt.results = scored.results.map((result) => ({
      questionId: result.questionId,
      correct: result.correct,
      correctOption: result.correctOption,
      explanation: result.explanation
    }));
    attempt.score = scored.score;
    attempt.total = scored.total;
    attempt.percentage = scored.percentage;
    attempt.proficiencyLevel = scored.proficiencyLevel;
    attempt.status = 'submitted';
    attempt.submittedAt = new Date();
    await attempt.save();

    await applyAssessmentResult(attempt, req.session);
    await awardAssessmentActivity(req.session.userId, attempt);
    return res.redirect(`/assessments/${attempt._id}?celebration=assessment`);
  } catch (error) {
    return next(new Error('Unable to submit the assessment right now.'));
  }
};

const applyAssessmentResult = async (attempt, session) => {
  let profile = await StudentProfile.findOne({ user: session.userId });
  let fullName = session.user && session.user.fullName;
  if (!profile && (typeof fullName !== 'string' || fullName.trim().length < 2)) {
    const user = await User.findById(session.userId);
    fullName = user && user.fullName;
  }
  if (!profile && typeof fullName === 'string' && fullName.trim().length >= 2) {
    profile = new StudentProfile({
      user: session.userId,
      fullName: fullName.trim()
    });
  }
  if (!profile) throw new Error('Unable to find or create your profile for the assessment result.');
  const normalize = (value) => String(value || '').trim().toLowerCase();
  const existing = profile.skills.find((skill) => normalize(skill.name) === normalize(attempt.skill));
  if (existing) existing.proficiencyLevel = attempt.proficiencyLevel;
  else profile.skills.push({
    name: attempt.skill,
    category: attempt.category,
    proficiencyLevel: attempt.proficiencyLevel,
    source: 'assessment'
  });
  await profile.save();
};

const awardAssessmentActivity = (userId, attempt) => recordActivity({
  userId,
  eventKey: `assessment:${attempt._id}`,
  activityType: 'assessment_completed',
  label: `${attempt.skill} assessment`,
  xp: 25,
  occurredAt: attempt.submittedAt || new Date(),
  metadata: { skill: attempt.skill, score: attempt.percentage }
});
