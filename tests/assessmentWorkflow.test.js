const assert = require('node:assert/strict');
const test = require('node:test');
const mongoose = require('mongoose');
const AssessmentAttempt = require('../models/AssessmentAttempt');
const StudentProfile = require('../models/StudentProfile');
const activityProgress = require('../services/activityProgress');

const originalRecordActivity = activityProgress.recordActivity;
const activityEvents = [];
activityProgress.recordActivity = async (event) => {
  activityEvents.push(event);
};

const assessmentController = require('../controllers/assessmentController');
const originalFindOneForStart = AssessmentAttempt.findOne;
AssessmentAttempt.findOne = () => ({ sort() { return this; }, lean: async () => null });
const { generateQuestions } = require('../services/assessmentEngine');

test('assessment creation uses the session owner and ignores submitted owner identifiers', async () => {
  const originalCreate = AssessmentAttempt.create;
  const ownerId = new mongoose.Types.ObjectId();
  const submittedOwnerId = new mongoose.Types.ObjectId();
  let created;
  let redirectPath;
  AssessmentAttempt.create = async (data) => {
    created = data;
    return { _id: '507f1f77bcf86cd799439011' };
  };

  try {
    await assessmentController.startAssessment({
      body: {
        skill: 'JavaScript',
        difficulty: 'beginner',
        timedMinutes: '0',
        userId: submittedOwnerId.toString()
      },
      session: { userId: ownerId.toString() }
    }, {
      redirect: (destination) => { redirectPath = destination; }
    }, (error) => { throw error; });

    assert.equal(created.user, ownerId.toString());
    assert.equal(created.skill, 'JavaScript');
    assert.equal(created.questions.length, 1);
    assert.equal(redirectPath, '/assessments/507f1f77bcf86cd799439011?available=1&requested=10');
  } finally {
    AssessmentAttempt.create = originalCreate;
  }
});

test('assessment result and profile update persist once while activity rewards use a stable event key', async () => {
  const originalFindOne = AssessmentAttempt.findOne;
  const originalProfileFindOne = StudentProfile.findOne;
  const ownerId = new mongoose.Types.ObjectId();
  const questions = generateQuestions('JavaScript', 'beginner');
  const savedAttempt = {
    _id: '507f1f77bcf86cd799439011',
    user: ownerId,
    skill: 'JavaScript',
    category: 'technical',
    difficulty: 'beginner',
    timedMinutes: 0,
    startedAt: new Date(),
    status: 'started',
    questions,
    answers: [],
    results: [],
    saveCount: 0,
    async save() { this.saveCount += 1; }
  };
  const profile = {
    skills: [{ name: 'JavaScript', category: 'technical', proficiencyLevel: 'beginner' }],
    saveCount: 0,
    async save() { this.saveCount += 1; }
  };
  AssessmentAttempt.findOne = async (filter) => {
    assert.equal(filter.user, ownerId.toString());
    return savedAttempt;
  };
  StudentProfile.findOne = async (filter) => {
    assert.deepEqual(filter, { user: ownerId.toString() });
    return profile;
  };
  const selectedOption = questions[0].answer;
  let redirectPath;
  const response = { redirect: (destination) => { redirectPath = destination; } };
  const next = (error) => { throw error; };

  try {
    activityEvents.length = 0;
    await assessmentController.submitAttempt({
      params: { attemptId: savedAttempt._id },
      body: { [`answer_${questions[0].id}`]: String(selectedOption) },
      session: { userId: ownerId.toString(), user: { fullName: 'Test Student' } }
    }, response, next);

    assert.equal(savedAttempt.status, 'submitted');
    assert.equal(savedAttempt.score, 1);
    assert.equal(savedAttempt.total, 1);
    assert.equal(savedAttempt.percentage, 100);
    assert.equal(savedAttempt.results[0].correct, true);
    assert.equal(savedAttempt.results[0].explanation, questions[0].explanation);
    assert.equal(profile.skills[0].proficiencyLevel, 'advanced');
    assert.equal(savedAttempt.saveCount, 1);
    assert.equal(profile.saveCount, 1);
    assert.equal(redirectPath, `/assessments/${savedAttempt._id}?celebration=assessment`);

    await assessmentController.submitAttempt({
      params: { attemptId: savedAttempt._id },
      body: {},
      session: { userId: ownerId.toString(), user: { fullName: 'Test Student' } }
    }, response, next);

    assert.equal(savedAttempt.saveCount, 1);
    assert.equal(profile.saveCount, 2);
    assert.equal(activityEvents.length, 2);
    assert.equal(activityEvents[0].eventKey, `assessment:${savedAttempt._id}`);
    assert.equal(activityEvents[1].eventKey, activityEvents[0].eventKey);
    assert.equal(redirectPath, `/assessments/${savedAttempt._id}`);
  } finally {
    AssessmentAttempt.findOne = originalFindOne;
    StudentProfile.findOne = originalProfileFindOne;
  }
});

test('assessment lookup scopes attempts to the session owner', async () => {
  const originalFindOne = AssessmentAttempt.findOne;
  const ownerId = new mongoose.Types.ObjectId();
  let query;
  AssessmentAttempt.findOne = (filter) => {
    query = filter;
    return { lean: async () => null };
  };
  let statusCode;
  let rendered;

  try {
    await assessmentController.renderAttempt({
      params: { attemptId: '507f1f77bcf86cd799439011' },
      session: { userId: ownerId.toString() }
    }, {
      status: (status) => {
        statusCode = status;
        return {
          render: (template, locals) => { rendered = { template, locals }; }
        };
      }
    }, (error) => { throw error; });

    assert.deepEqual(query, {
      _id: '507f1f77bcf86cd799439011',
      user: ownerId.toString()
    });
    assert.equal(statusCode, 404);
    assert.equal(rendered.template, 'errors/404');
  } finally {
    AssessmentAttempt.findOne = originalFindOne;
  }
});

test.after(() => {
  AssessmentAttempt.findOne = originalFindOneForStart;
  activityProgress.recordActivity = originalRecordActivity;
});
