const assert = require('node:assert/strict');
const { once } = require('node:events');
const path = require('node:path');
const test = require('node:test');
const ejs = require('ejs');
const express = require('express');
const StudentActivity = require('../models/StudentActivity');
const CompanionSettings = require('../models/CompanionSettings');
const ProgressSnapshot = require('../models/ProgressSnapshot');
const { getAchievements, getLevel, getStreaks, buildDailySeries } = require('../services/activityProgress');
const { buildPandaReply } = require('../services/nexaPanda');
const { buildReadinessReport } = require('../services/readinessReport');
const companionRoutes = require('../routes/companionRoutes');
const analyticsRoutes = require('../routes/analyticsRoutes');
const readinessRoutes = require('../routes/readinessRoutes');

test('companion levels and achievements are derived from earned XP and activity records', () => {
  assert.equal(getLevel(0).name, 'Baby');
  assert.equal(getLevel(150).name, 'Smart');
  assert.equal(getLevel(1200).name, 'Legendary');
  const activities = [
    { activityType: 'assessment_completed', metadata: { score: 90 } },
    { activityType: 'roadmap_task_completed', metadata: {} }
  ];
  const achievements = getAchievements(activities, 100, { longest: 3 });
  assert.deepEqual(achievements.map((item) => item.id), [
    'first-assessment',
    'first-task',
    'assessment-ace',
    'three-day-streak',
    'century-xp'
  ]);
});

test('streak counts consecutive UTC dates and analytics series uses actual activity counts', () => {
  const streak = getStreaks(['2026-11-19', '2026-11-20', '2026-11-21'], '2026-11-21');
  assert.deepEqual(streak, { current: 3, longest: 3 });
  const series = buildDailySeries([
    { activityDate: '2026-11-20' },
    { activityDate: '2026-11-20' }
  ], 2, new Date('2026-11-21T12:00:00Z'));
  assert.deepEqual(series.map((item) => item.count), [2, 0]);
});

test('NexaPanda responses use supplied saved data and offer supportive reminders', () => {
  const context = {
    name: 'Student',
    profileCompletion: 62,
    skillCount: 3,
    assessmentCount: 2,
    xp: 75,
    streak: 2,
    topRole: { roleName: 'Frontend Developer', matchPercentage: 68, explanation: 'A rule-based match.' },
    latestAttempt: { skill: 'JavaScript', score: 2, total: 3, percentage: 67, proficiencyLevel: 'intermediate' },
    gap: { roleName: 'Frontend Developer', overallGap: 45, gaps: [{ name: 'CSS', current: 'Missing', priority: 'High' }] },
    nextTask: 'Beginner CSS'
  };
  assert.match(buildPandaReply('How is my progress?', context).text, /62% complete/);
  assert.match(buildPandaReply('What career do you recommend?', context).text, /Frontend Developer at 68%/);
  assert.match(buildPandaReply('What did I score?', context).text, /2\/3 \(67%\)/);
  assert.match(buildPandaReply('I feel overwhelmed', context).text, /No pressure/);
});

test('readiness score is bounded, explains available dimensions, and does not claim guaranteed readiness', () => {
  const report = buildReadinessReport({
    profile: { projects: [], certifications: [] },
    profileCompletion: 50,
    approvedSkills: [],
    attempts: [],
    roles: [],
    gap: { gaps: [{ isMissing: true }, { isMissing: false }], overallGap: 50 },
    roadmapProgress: 0,
    hasRoadmap: false
  });
  assert.ok(report.score >= 0 && report.score <= 100);
  assert.equal(report.dimensions.some((item) => item.key === 'Assessment performance'), false);
  assert.ok(report.nextSteps.length);
});

test('new progress models enforce user ownership and stable activity keys', () => {
  assert.equal(StudentActivity.schema.path('user').options.ref, 'User');
  assert.ok(StudentActivity.schema.indexes().some(([keys, options]) => (
    keys.user === 1 && keys.eventKey === 1 && options.unique
  )));
  assert.equal(CompanionSettings.schema.path('user').options.unique, true);
  assert.ok(ProgressSnapshot.schema.indexes().some(([keys, options]) => (
    keys.user === 1 && keys.snapshotDate === 1 && options.unique
  )));
});

test('analytics and readiness templates render complete empty states', async () => {
  const views = path.resolve(__dirname, '../views/pages');
  const profile = null;
  const insights = {
    profile,
    profileCompletion: 0,
    approvedSkills: [],
    skills: [],
    attempts: [],
    roles: [],
    topRole: null,
    gap: null,
    activeRoadmap: null,
    roadmapTasks: [],
    completedTasks: 0,
    roadmapProgress: 0
  };
  const progress = { activities: [], xp: 0, streak: 0, longestStreak: 0, achievements: [] };
  const common = {
    isAuthenticated: true,
    currentUser: { fullName: 'New Student' },
    title: 'Test',
    insights,
    progress,
    companionLevel: getLevel(0)
  };
  const analyticsHtml = await ejs.renderFile(path.join(views, 'analytics.ejs'), {
    ...common,
    weeklyActivity: buildDailySeries([], 7),
    monthlyActivity: buildDailySeries([], 30),
    weeklyMaximum: 1,
    monthlyMaximum: 1,
    assessmentAverage: null,
    improvements: [],
    proficiencyImprovements: [],
    gapReduction: null
  });
  const report = buildReadinessReport({
    profile,
    profileCompletion: 0,
    approvedSkills: [],
    attempts: [],
    roles: [],
    gap: null,
    roadmapProgress: 0,
    hasRoadmap: false
  });
  const reportHtml = await ejs.renderFile(path.join(views, 'readiness-report.ejs'), {
    ...common,
    report,
    generatedAt: new Date()
  });
  assert.match(analyticsHtml, /No learning activity was recorded/);
  assert.match(reportHtml, /Print \/ Save as PDF/);
  assert.match(reportHtml, /not a guarantee of employment/);
});

test('new companion, analytics, and report routes redirect anonymous users before controller access', async () => {
  const app = express();
  app.use((req, res, next) => { req.session = {}; next(); });
  app.use('/api/companion', companionRoutes);
  app.use('/analytics', analyticsRoutes);
  app.use('/readiness', readinessRoutes);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    for (const route of ['/api/companion', '/api/companion/chat', '/analytics', '/readiness']) {
      const response = await fetch(`http://127.0.0.1:${server.address().port}${route}`, { redirect: 'manual' });
      assert.equal(response.status, 302);
      assert.equal(response.headers.get('location'), '/login');
    }
  } finally {
    server.close();
    await once(server, 'close');
  }
});
