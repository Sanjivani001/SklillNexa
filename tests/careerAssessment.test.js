const assert = require('node:assert/strict');
const test = require('node:test');
const AssessmentAttempt = require('../models/AssessmentAttempt');
const CareerRecommendation = require('../models/CareerRecommendation');
const LearningRoadmap = require('../models/LearningRoadmap');
const { canonicalSkills, getQuestionSet } = require('../services/questionBank');
const { scoreAttempt, generateQuestions } = require('../services/assessmentEngine');
const { recommendedQuestionCount } = require('../services/assessmentEngine');
const { recommendRoles, buildSkillGap } = require('../services/careerEngine');
const { buildRoadmapTasks } = require('../services/roadmapEngine');

test('question bank includes every required popular skill and all difficulties', () => {
  for (const skill of [
    'JavaScript','Python','Java','HTML','CSS','Node.js','Express.js','MongoDB',
    'SQL fundamentals','React fundamentals','Data Structures and Algorithms','communication skills'
  ]) {
    assert.ok(canonicalSkills.includes(skill));
    assert.ok(getQuestionSet(skill, 'beginner').length);
    assert.ok(getQuestionSet(skill, 'intermediate').length);
    assert.ok(getQuestionSet(skill, 'advanced').length);
  }
});

test('assessment scoring calculates score, percentage, and proficiency', () => {
  const questions = generateQuestions('JavaScript', 'beginner');
  const perfect = questions.map((question) => ({ questionId: question.id, selectedOption: question.answer }));
  const perfectResult = scoreAttempt(questions, perfect);
  assert.equal(perfectResult.percentage, 100);
  assert.equal(perfectResult.proficiencyLevel, 'advanced');
  assert.equal(perfectResult.results[0].correct, true);
  assert.equal(perfectResult.results[0].correctOption, questions[0].answer);
  assert.equal(perfectResult.results[0].explanation, questions[0].explanation);
  const wrong = questions.map((question) => ({ questionId: question.id, selectedOption: (question.answer + 1) % 4 }));
  assert.equal(scoreAttempt(questions, wrong).percentage, 0);
  assert.equal(scoreAttempt(questions, wrong).proficiencyLevel, 'beginner');
});

test('adaptive counts map each score band and use ten questions for first attempt', () => {
  assert.equal(recommendedQuestionCount(null), 10);
  for (const [score, expected] of [[0,20],[39,20],[40,30],[59,30],[60,40],[74,40],[75,60],[84,60],[85,80],[94,80],[95,100],[100,100]]) {
    assert.equal(recommendedQuestionCount({ status: 'submitted', percentage: score }), expected);
  }
  assert.equal(recommendedQuestionCount({ status: 'started', percentage: 100 }), 10);
});

test('generated assessment questions are unique and safely limited by actual bank size', () => {
  for (const skill of canonicalSkills) for (const difficulty of ['beginner','intermediate','advanced']) {
    const questions = generateQuestions(skill, difficulty, 100, () => 0.5);
    assert.equal(new Set(questions.map((question) => question.id)).size, questions.length);
    assert.equal(questions.length, getQuestionSet(skill, difficulty, 100).length);
    assert.ok(questions.every((question) => question.options.length === 4 && question.answer >= 0 && question.answer < 4));
  }
  assert.equal(generateQuestions('JavaScript', 'beginner', 10).length, 1);
});

test('career recommendation is rule-based and skill-gap prioritizes missing skills', () => {
  const profile = {
    fieldOfStudy: 'Computer Science',
    preferredJobRoles: ['Frontend Developer'],
    preferredCareerDomains: ['Web'],
    skills: [{ name: 'HTML', proficiencyLevel: 'advanced' }, { name: 'CSS', proficiencyLevel: 'beginner' }],
    projects: [],
    certifications: []
  };
  const roles = recommendRoles(profile, []);
  assert.ok(roles.length > 0);
  assert.ok(roles[0].matchPercentage >= 0 && roles[0].matchPercentage <= 100);
  const gap = buildSkillGap(profile, [], 'Frontend Developer');
  assert.ok(gap.gaps.some((item) => item.isMissing));
  assert.ok(gap.gaps.every((item) => item.priority === 'High' || item.priority === 'Medium' || item.priority === 'Low'));
});

test('roadmap is generated only from gaps and completion data determines progress', () => {
  const gap = buildSkillGap({ skills: [{ name: 'HTML', proficiencyLevel: 'advanced' }] }, [], 'Frontend Developer');
  const tasks = buildRoadmapTasks('Frontend Developer', gap);
  assert.ok(tasks.length);
  assert.ok(tasks.every((task) => task.resourceUrl.startsWith('https://') && task.exercise));
  assert.ok(tasks.every((task) => task.weekNumber >= 1 && task.dayNumber >= 1 && task.dayNumber <= 5));
  assert.ok(tasks.every((task) => task.completed === false));
  const completed = tasks.filter((task) => task.completed).length;
  assert.equal(tasks.length ? Math.round((completed / tasks.length) * 100) : 0, 0);
});

test('new models owner-link attempts and roadmap records to users', () => {
  assert.equal(AssessmentAttempt.schema.path('user').options.ref, 'User');
  assert.equal(CareerRecommendation.schema.path('user').options.unique, true);
  assert.equal(LearningRoadmap.schema.path('user').options.ref, 'User');
});
