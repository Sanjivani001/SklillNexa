const assert = require('node:assert/strict');
const { once } = require('node:events');
const path = require('node:path');
const test = require('node:test');
const ejs = require('ejs');
const express = require('express');
const mongoose = require('mongoose');
const StudentProfile = require('../models/StudentProfile');
const { calculateProfileCompletion } = require('../services/profileCompletion');
const { isAuthenticated } = require('../middleware/auth');
const profileRoutes = require('../routes/profileRoutes');
const profileController = require('../controllers/profileController');
const authController = require('../controllers/authController');
const siteController = require('../controllers/siteController');
const insightsService = require('../services/studentInsights');
const activityProgress = require('../services/activityProgress');
const getSessionSecret = require('../config/sessionSecret');

test('session secret is required for production startup', () => {
  assert.throws(
    () => getSessionSecret({ NODE_ENV: 'production' }),
    {
      name: 'Error',
      message: 'SESSION_SECRET must be configured before starting SkillNexa.'
    }
  );
});

test('configured session secret is passed through without alteration', () => {
  const secret = 'unit-test-only-random-secret';
  assert.equal(getSessionSecret({ NODE_ENV: 'production', SESSION_SECRET: secret }), secret);
  assert.equal(getSessionSecret({ NODE_ENV: 'development', SESSION_SECRET: secret }), secret);
});

test('profile completion is zero for a missing profile and ignores placeholders', () => {
  assert.equal(calculateProfileCompletion(null), 0);
  assert.equal(calculateProfileCompletion({
    fullName: 'N/A',
    phone: 'none',
    location: '',
    professionalBio: 'Select one',
    institution: 'not provided',
    degree: '',
    fieldOfStudy: '',
    graduationYear: undefined,
    currentAcademicYear: '',
    academicStatus: '',
    skills: [],
    preferredCareerDomains: ['none'],
    preferredJobRoles: [],
    preferredWorkMode: '',
    careerGoals: '',
    certifications: [],
    projects: []
  }), 0);
  assert.equal(calculateProfileCompletion({
    skills: [{ name: 'None', category: 'technical', proficiencyLevel: 'advanced' }],
    certifications: [{
      certificateName: 'TBD',
      issuingOrganization: 'Example Organization'
    }],
    projects: [{
      title: 'Select a project',
      description: 'A project description.',
      projectStatus: 'completed'
    }]
  }), 0);
});

test('profile completion applies the documented section weights', () => {
  assert.equal(calculateProfileCompletion({
    skills: [{ name: 'JavaScript', category: 'technical', proficiencyLevel: 'advanced' }]
  }), 20);
  assert.equal(calculateProfileCompletion({
    certifications: [{
      certificateName: 'Certificate',
      issuingOrganization: 'Example Organization'
    }]
  }), 10);
  assert.equal(calculateProfileCompletion({
    projects: [{
      title: 'Project',
      description: 'Project details.',
      projectStatus: 'completed'
    }]
  }), 15);
  assert.equal(calculateProfileCompletion({
    fullName: 'Student',
    phone: '555-0100',
    location: 'Toronto',
    professionalBio: 'Interested in web development.',
    institution: 'Example University',
    degree: 'BSc',
    fieldOfStudy: 'Computer Science',
    graduationYear: 2027,
    currentAcademicYear: 'Year 3',
    academicStatus: 'studying',
    skills: [{
      name: 'JavaScript',
      category: 'technical',
      proficiencyLevel: 'advanced'
    }],
    preferredCareerDomains: ['Technology'],
    preferredJobRoles: ['Developer'],
    preferredWorkMode: 'hybrid',
    careerGoals: 'Build accessible applications.',
    certifications: [{
      certificateName: 'Certificate',
      issuingOrganization: 'Example Organization'
    }],
    projects: [{
      title: 'Project',
      description: 'Project details.',
      projectStatus: 'completed'
    }]
  }), 100);
});

test('StudentProfile enforces a unique user reference and validates embedded entries', async () => {
  assert.equal(StudentProfile.schema.path('user').options.unique, true);
  assert.equal(StudentProfile.schema.path('user').options.ref, 'User');
  assert.ok(StudentProfile.schema.path('skills').schema.path('proficiencyLevel').enumValues.includes('not_assessed'));

  const validProfile = new StudentProfile({
    user: new mongoose.Types.ObjectId(),
    fullName: 'Student Name',
    skills: [{
      name: 'JavaScript',
      category: 'technical',
      proficiencyLevel: 'advanced'
    }],
    certifications: [{
      certificateName: 'Web Certificate',
      issuingOrganization: 'Example Organization'
    }],
    projects: [{
      title: 'Portfolio',
      description: 'A personal portfolio project.',
      projectStatus: 'completed'
    }]
  });

  await assert.doesNotReject(validProfile.validate());

  const notAssessedProfile = new StudentProfile({
    user: new mongoose.Types.ObjectId(),
    fullName: 'Student Name',
    skills: [{
      name: 'React',
      category: 'technical',
      proficiencyLevel: 'not_assessed'
    }]
  });
  await assert.doesNotReject(notAssessedProfile.validate());
  assert.equal(calculateProfileCompletion({ skills: notAssessedProfile.skills }), 20);

  const invalidProfile = new StudentProfile({
    user: new mongoose.Types.ObjectId(),
    fullName: 'Student Name',
    skills: [{
      name: 'JavaScript',
      category: 'untrusted',
      proficiencyLevel: 'guru'
    }]
  });

  await assert.rejects(invalidProfile.validate(), { name: 'ValidationError' });
});

test('authentication middleware redirects anonymous requests and allows signed-in requests', () => {
  let redirectPath;
  let nextCalled = false;
  const response = {
    redirect: (destination) => {
      redirectPath = destination;
    }
  };

  isAuthenticated({ session: {} }, response, () => {
    nextCalled = true;
  });

  assert.equal(redirectPath, '/login');
  assert.equal(nextCalled, false);

  isAuthenticated({ session: { userId: 'session-user-id' } }, response, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, true);
});

test('logout destroys the session and prevents subsequent protected access', () => {
  const req = {
    session: {
      destroy: (callback) => {
        req.session = null;
        callback(null);
      }
    }
  };
  let clearedCookie;
  let redirectPath;

  authController.logout(
    req,
    {
      clearCookie: (name) => {
        clearedCookie = name;
      },
      redirect: (destination) => {
        redirectPath = destination;
      }
    },
    (error) => {
      throw error;
    }
  );

  assert.equal(req.session, null);
  assert.equal(clearedCookie, 'skillnexa.sid');
  assert.equal(redirectPath, '/');

  let nextCalled = false;
  let loginRedirect;
  isAuthenticated(req, {
    redirect: (destination) => {
      loginRedirect = destination;
    }
  }, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, false);
  assert.equal(loginRedirect, '/login');
});

test('every profile route redirects anonymous requests before accessing profile data', async () => {
  const app = express();
  app.use(express.urlencoded({ extended: true }));
  app.use((req, res, next) => {
    req.session = {};
    res.locals.isAuthenticated = false;
    res.locals.currentUser = null;
    next();
  });
  app.use('/profile', profileRoutes);

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  const cases = [
    ['GET', '/profile'],
    ['GET', '/profile/edit'],
    ['POST', '/profile'],
    ['POST', '/profile/skills'],
    ['POST', '/profile/skills/507f1f77bcf86cd799439011/delete'],
    ['POST', '/profile/certifications'],
    ['POST', '/profile/certifications/507f1f77bcf86cd799439011/delete'],
    ['POST', '/profile/projects'],
    ['POST', '/profile/projects/507f1f77bcf86cd799439011/delete']
  ];

  try {
    for (const [method, route] of cases) {
      const response = await fetch(`http://127.0.0.1:${address.port}${route}`, {
        method,
        redirect: 'manual'
      });

      assert.equal(response.status, 302, `${method} ${route} should require authentication`);
      assert.equal(response.headers.get('location'), '/login');
    }
  } finally {
    server.close();
    await once(server, 'close');
  }
});

test('profile creation uses the authenticated session owner and ignores role or password fields', async () => {
  const authenticatedUserId = new mongoose.Types.ObjectId();
  const submittedUserId = new mongoose.Types.ObjectId();
  const originalFindOne = StudentProfile.findOne;
  const originalSave = StudentProfile.prototype.save;
  let queryFilter;
  let savedProfile;
  const app = express();

  StudentProfile.findOne = async (filter) => {
    queryFilter = filter;
    return null;
  };
  StudentProfile.prototype.save = async function () {
    savedProfile = this;
    return this;
  };

  app.use(express.urlencoded({ extended: true }));
  app.use((req, res, next) => {
    req.session = {
      userId: authenticatedUserId.toString(),
      user: { fullName: 'Registered Name' }
    };
    res.locals.isAuthenticated = true;
    res.locals.currentUser = req.session.user;
    next();
  });
  app.use('/profile', profileRoutes);

  const server = app.listen(0, '127.0.0.1');

  try {
    await once(server, 'listening');
    const response = await fetch(`http://127.0.0.1:${server.address().port}/profile`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        fullName: 'Student Name',
        userId: submittedUserId.toString(),
        role: 'admin',
        password: 'attacker-controlled'
      }),
      redirect: 'manual'
    });

    assert.equal(response.status, 302);
    assert.deepEqual(queryFilter, { user: authenticatedUserId.toString() });
    assert.equal(savedProfile.user.toString(), authenticatedUserId.toString());
    assert.equal(savedProfile.get('role'), undefined);
    assert.equal(savedProfile.get('password'), undefined);
  } finally {
    server.close();
    await once(server, 'close');
    StudentProfile.findOne = originalFindOne;
    StudentProfile.prototype.save = originalSave;
  }
});

test('invalid profile inputs are rejected without saving or rendering executable markup', async () => {
  const userId = new mongoose.Types.ObjectId();
  const originalFindOne = StudentProfile.findOne;
  const originalSave = StudentProfile.prototype.save;
  let saveCalls = 0;
  const app = express();

  StudentProfile.findOne = async () => null;
  StudentProfile.prototype.save = async function () {
    saveCalls += 1;
    return this;
  };

  app.set('view engine', 'ejs');
  app.set('views', path.resolve(__dirname, '../views'));
  app.use(express.urlencoded({ extended: true }));
  app.use((req, res, next) => {
    req.session = { userId: userId.toString(), user: { fullName: 'Student Name' } };
    res.locals.isAuthenticated = true;
    res.locals.currentUser = req.session.user;
    next();
  });
  app.use('/profile', profileRoutes);

  const server = app.listen(0, '127.0.0.1');

  try {
    await once(server, 'listening');
    const response = await fetch(`http://127.0.0.1:${server.address().port}/profile`, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: 'fullName%5Bunexpected%5D=%3Cscript%3Ealert%281%29%3C%2Fscript%3E&academicStatus=admin',
      redirect: 'manual'
    });
    const html = await response.text();

    assert.equal(response.status, 400);
    assert.equal(saveCalls, 0);
    assert.match(html, /Please review the following/);
    assert.doesNotMatch(html, /<script>alert/);
    assert.match(html, /&lt;script&gt;|plain text|valid academic status/i);
  } finally {
    server.close();
    await once(server, 'close');
    StudentProfile.findOne = originalFindOne;
    StudentProfile.prototype.save = originalSave;
  }
});

test('invalid profile and collection values are rejected with clear errors', async () => {
  const userId = new mongoose.Types.ObjectId();
  const originalFindOne = StudentProfile.findOne;
  const originalSave = StudentProfile.prototype.save;
  let saveCalls = 0;
  const app = express();

  StudentProfile.findOne = async () => null;
  StudentProfile.prototype.save = async function () {
    saveCalls += 1;
    return this;
  };

  app.set('view engine', 'ejs');
  app.set('views', path.resolve(__dirname, '../views'));
  app.use(express.urlencoded({ extended: true }));
  app.use((req, res, next) => {
    req.session = { userId: userId.toString(), user: { fullName: 'Student Name' } };
    res.locals.isAuthenticated = true;
    res.locals.currentUser = req.session.user;
    next();
  });
  app.use('/profile', profileRoutes);

  const server = app.listen(0, '127.0.0.1');
  const cases = [
    ['/profile', { fullName: 'Student Name', graduationYear: 'abcd' }, /Graduation year must be between/],
    ['/profile/skills', {
      name: 'JavaScript',
      category: 'technical',
      proficiencyLevel: 'master'
    }, /Choose a valid proficiency level/],
    ['/profile/projects', {
      description: 'Project details.',
      projectStatus: 'completed'
    }, /Project title is required/],
    ['/profile/certifications', {
      certificateName: 'Certificate',
      issuingOrganization: 'Organization',
      credentialUrl: 'javascript:alert(1)'
    }, /Credential URL must be a valid http or https URL/],
    ['/profile', {
      fullName: 'Student Name',
      professionalBio: 'a'.repeat(1001)
    }, /Please check the submitted text fields/],
    ['/profile', {}, /Full name is required/]
  ];

  try {
    await once(server, 'listening');

    for (const [route, fields, expectedError] of cases) {
      const response = await fetch(`http://127.0.0.1:${server.address().port}${route}`, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams(fields),
        redirect: 'manual'
      });
      const html = await response.text();

      assert.equal(response.status, 400, `${route} should reject invalid input`);
      assert.match(html, expectedError);
    }

    assert.equal(saveCalls, 0);
  } finally {
    server.close();
    await once(server, 'close');
    StudentProfile.findOne = originalFindOne;
    StudentProfile.prototype.save = originalSave;
  }
});

test('clearing graduation year removes the previously saved value', async () => {
  const profile = new StudentProfile({
    user: new mongoose.Types.ObjectId(),
    fullName: 'Student Name',
    graduationYear: 2028
  });
  const originalFindOne = StudentProfile.findOne;
  const originalSave = StudentProfile.prototype.save;
  let redirectPath;

  StudentProfile.findOne = async () => profile;
  StudentProfile.prototype.save = async function () {
    return this;
  };

  try {
    await profileController.saveProfile(
      {
        body: { fullName: 'Student Name', graduationYear: '' },
        session: { userId: profile.user.toString() }
      },
      {
        redirect: (destination) => {
          redirectPath = destination;
        }
      },
      (error) => {
        throw error;
      }
    );

    assert.equal(redirectPath, '/profile?success=profile');
    assert.equal(profile.graduationYear, undefined);
  } finally {
    StudentProfile.findOne = originalFindOne;
    StudentProfile.prototype.save = originalSave;
  }
});

test('two authenticated users cannot read or mutate each other profile collections', async () => {
  const firstUserId = new mongoose.Types.ObjectId();
  const secondUserId = new mongoose.Types.ObjectId();
  const firstProfile = new StudentProfile({
    user: firstUserId,
    fullName: 'First Student',
    skills: [{
      name: 'First skill',
      category: 'technical',
      proficiencyLevel: 'advanced'
    }],
    certifications: [{
      certificateName: 'First certificate',
      issuingOrganization: 'First organization'
    }],
    projects: [{
      title: 'First project',
      description: 'First project details.',
      projectStatus: 'completed'
    }]
  });
  const secondProfile = new StudentProfile({
    user: secondUserId,
    fullName: 'Second Student',
    skills: [{
      name: 'Second skill',
      category: 'soft',
      proficiencyLevel: 'intermediate'
    }],
    certifications: [{
      certificateName: 'Second certificate',
      issuingOrganization: 'Second organization'
    }],
    projects: [{
      title: 'Second project',
      description: 'Second project details.',
      projectStatus: 'ongoing'
    }]
  });
  const profiles = new Map([
    [firstUserId.toString(), firstProfile],
    [secondUserId.toString(), secondProfile]
  ]);
  const queryFilters = [];
  const originalFindOne = StudentProfile.findOne;
  const originalSave = StudentProfile.prototype.save;
  const app = express();
  const secondSkillId = secondProfile.skills[0]._id.toString();
  const secondCertificationId = secondProfile.certifications[0]._id.toString();
  const secondProjectId = secondProfile.projects[0]._id.toString();

  StudentProfile.findOne = async (filter) => {
    queryFilters.push(filter);
    return profiles.get(String(filter.user)) || null;
  };
  StudentProfile.prototype.save = async function () {
    profiles.set(this.user.toString(), this);
    return this;
  };

  app.set('view engine', 'ejs');
  app.set('views', path.resolve(__dirname, '../views'));
  app.use(express.urlencoded({ extended: true }));
  app.use((req, res, next) => {
    const userId = req.get('x-test-user');
    req.session = userId ? { userId, user: { fullName: userId === firstUserId.toString() ? 'First Student' : 'Second Student' } } : {};
    res.locals.isAuthenticated = !!userId;
    res.locals.currentUser = req.session.user || null;
    next();
  });
  app.use('/profile', profileRoutes);

  const server = app.listen(0, '127.0.0.1');

  const request = async (userId, route, options = {}) => fetch(
    `http://127.0.0.1:${server.address().port}${route}`,
    {
      ...options,
      headers: {
        ...(options.body ? { 'content-type': 'application/x-www-form-urlencoded' } : {}),
        'x-test-user': userId,
        ...options.headers
      },
      redirect: 'manual'
    }
  );

  try {
    await once(server, 'listening');
    const firstView = await request(firstUserId.toString(), '/profile');
    const firstHtml = await firstView.text();
    assert.equal(firstView.status, 200);
    assert.match(firstHtml, /First Student/);
    assert.match(firstHtml, /First skill/);
    assert.doesNotMatch(firstHtml, /Second Student|Second skill|Second certificate|Second project/);

    const secondView = await request(secondUserId.toString(), '/profile');
    const secondHtml = await secondView.text();
    assert.equal(secondView.status, 200);
    assert.match(secondHtml, /Second Student/);
    assert.match(secondHtml, /Second skill/);
    assert.doesNotMatch(secondHtml, /First Student|First skill|First certificate|First project/);

    const foreignItemRoutes = [
      `/profile/skills/${secondSkillId}/delete`,
      `/profile/certifications/${secondCertificationId}/delete`,
      `/profile/projects/${secondProjectId}/delete`
    ];

    for (const route of foreignItemRoutes) {
      const response = await request(firstUserId.toString(), route, { method: 'POST' });
      assert.equal(response.status, 404, `${route} should not expose another user's item`);
    }

    const foreignUpdateCases = [
      ['/profile/skills', {
        skillId: secondSkillId,
        name: 'Changed by first student',
        category: 'soft',
        proficiencyLevel: 'beginner'
      }],
      ['/profile/certifications', {
        certificateId: secondCertificationId,
        certificateName: 'Changed certificate',
        issuingOrganization: 'Changed organization'
      }],
      ['/profile/projects', {
        projectId: secondProjectId,
        title: 'Changed project',
        description: 'Changed by first student.',
        projectStatus: 'paused'
      }]
    ];

    for (const [route, fields] of foreignUpdateCases) {
      const response = await request(firstUserId.toString(), route, {
        method: 'POST',
        body: new URLSearchParams(fields)
      });
      assert.equal(response.status, 400, `${route} should reject another user's item ID`);
    }

    const updateResponse = await request(firstUserId.toString(), '/profile', {
      method: 'POST',
      body: new URLSearchParams({
        userId: secondUserId.toString(),
        fullName: 'Updated First Student',
        institution: 'First University'
      })
    });
    assert.equal(updateResponse.status, 302);
    assert.equal(firstProfile.fullName, 'Updated First Student');
    assert.equal(firstProfile.institution, 'First University');
    assert.equal(secondProfile.fullName, 'Second Student');

    const addSkillResponse = await request(firstUserId.toString(), '/profile/skills', {
      method: 'POST',
      body: new URLSearchParams({
        userId: secondUserId.toString(),
        name: 'First new skill',
        category: 'technical',
        proficiencyLevel: 'beginner'
      })
    });
    assert.equal(addSkillResponse.status, 302);
    assert.equal(firstProfile.skills.length, 2);
    assert.equal(secondProfile.skills.length, 1);

    const addCertificationResponse = await request(firstUserId.toString(), '/profile/certifications', {
      method: 'POST',
      body: new URLSearchParams({
        userId: secondUserId.toString(),
        certificateName: 'First new certificate',
        issuingOrganization: 'First organization'
      })
    });
    assert.equal(addCertificationResponse.status, 302);
    assert.equal(firstProfile.certifications.length, 2);
    assert.equal(secondProfile.certifications.length, 1);

    const addProjectResponse = await request(firstUserId.toString(), '/profile/projects', {
      method: 'POST',
      body: new URLSearchParams({
        userId: secondUserId.toString(),
        title: 'First new project',
        description: 'Created for the first student.',
        projectStatus: 'ongoing'
      })
    });
    assert.equal(addProjectResponse.status, 302);
    assert.equal(firstProfile.projects.length, 2);
    assert.equal(secondProfile.projects.length, 1);

    const skillId = firstProfile.skills[1]._id.toString();
    const updateSkill = await request(firstUserId.toString(), '/profile/skills', {
      method: 'POST',
      body: new URLSearchParams({
        skillId,
        name: 'Updated First skill',
        category: 'technical',
        proficiencyLevel: 'advanced'
      })
    });
    assert.equal(updateSkill.status, 302);
    assert.equal(firstProfile.skills[1].name, 'Updated First skill');

    const certificateId = firstProfile.certifications[1]._id.toString();
    const updateCertification = await request(firstUserId.toString(), '/profile/certifications', {
      method: 'POST',
      body: new URLSearchParams({
        certificateId,
        certificateName: 'Updated First certificate',
        issuingOrganization: 'Updated organization'
      })
    });
    assert.equal(updateCertification.status, 302);
    assert.equal(firstProfile.certifications[1].certificateName, 'Updated First certificate');

    const projectId = firstProfile.projects[1]._id.toString();
    const updateProject = await request(firstUserId.toString(), '/profile/projects', {
      method: 'POST',
      body: new URLSearchParams({
        projectId,
        title: 'Updated First project',
        description: 'Updated first project details.',
        projectStatus: 'completed'
      })
    });
    assert.equal(updateProject.status, 302);
    assert.equal(firstProfile.projects[1].title, 'Updated First project');

    const deleteSkill = await request(firstUserId.toString(), `/profile/skills/${skillId}/delete`, {
      method: 'POST'
    });
    const deleteCertification = await request(
      firstUserId.toString(),
      `/profile/certifications/${certificateId}/delete`,
      { method: 'POST' }
    );
    const deleteProject = await request(
      firstUserId.toString(),
      `/profile/projects/${projectId}/delete`,
      { method: 'POST' }
    );
    assert.equal(deleteSkill.status, 302);
    assert.equal(deleteCertification.status, 302);
    assert.equal(deleteProject.status, 302);
    assert.equal(firstProfile.skills.length, 1);
    assert.equal(firstProfile.certifications.length, 1);
    assert.equal(firstProfile.projects.length, 1);

    assert.ok(queryFilters.length >= 12);
    assert.ok(queryFilters.every((filter) => (
      filter && Object.keys(filter).length === 1 && filter.user
    )));
  } finally {
    server.close();
    await once(server, 'close');
    StudentProfile.findOne = originalFindOne;
    StudentProfile.prototype.save = originalSave;
  }
});

test('dashboard renders saved profile metrics and queries by the session user', async () => {
  const userId = new mongoose.Types.ObjectId();
  const profile = new StudentProfile({
    user: userId,
    fullName: 'Dashboard Student',
    institution: 'Saved University',
    degree: 'Saved Degree',
    skills: [{
      name: 'Saved Skill',
      category: 'technical',
      proficiencyLevel: 'advanced'
    }],
    certifications: [{
      certificateName: 'Saved Certificate',
      issuingOrganization: 'Saved Organization'
    }],
    projects: [{
      title: 'Saved Project',
      description: 'Saved project details.',
      projectStatus: 'completed'
    }]
  });
  const originalLoadInsights = insightsService.loadStudentInsights;
  const originalGetProgress = activityProgress.getProgressSummary;
  const expectedUserId = userId.toString();
  let queriedUserId;
  let rendered;

  insightsService.loadStudentInsights = async (userId) => {
    queriedUserId = userId;
    return {
      profile,
      profileCompletion: calculateProfileCompletion(profile),
      approvedSkills: [],
      resumes: [],
      latestAttempt: null,
      topRole: null,
      gap: null,
      activeRoadmap: null,
      roadmapProgress: 0,
      roadmapTasks: [],
      completedTasks: 0
    };
  };
  activityProgress.getProgressSummary = async (userId) => {
    assert.equal(userId, expectedUserId);
    return { xp: 0, streak: 0, achievements: [] };
  };

  try {
    await siteController.renderDashboard(
      { session: { userId: expectedUserId, user: { fullName: 'Session Student' } } },
      {
        render: (template, locals) => {
          rendered = { template, locals };
        }
      },
      (error) => {
        throw error;
      }
    );

    assert.equal(queriedUserId, expectedUserId);
    assert.equal(rendered.template, 'pages/dashboard');
    assert.equal(rendered.locals.profile, profile);
    assert.equal(rendered.locals.completion, calculateProfileCompletion(profile));
    const dashboardHtml = await ejs.renderFile(
      path.resolve(__dirname, '../views/pages/dashboard.ejs'),
      {
        ...rendered.locals,
        isAuthenticated: true,
        currentUser: { fullName: 'Session Student' }
      }
    );
    assert.match(dashboardHtml, /Dashboard Student/);
    assert.match(dashboardHtml, /Saved Degree · Saved University/);
    assert.match(dashboardHtml, />1</);
    assert.match(dashboardHtml, /aria-valuenow="57"/);
  } finally {
    insightsService.loadStudentInsights = originalLoadInsights;
    activityProgress.getProgressSummary = originalGetProgress;
  }
});

test('profile, edit, and dashboard EJS pages render for a student with no profile yet', async () => {
  const viewsDirectory = path.resolve(__dirname, '../views/pages');
  const common = {
    isAuthenticated: true,
    currentUser: { fullName: 'Student Name' },
    user: { fullName: 'Student Name' },
    profile: null,
    approvedSkills: [],
    resumes: [],
    latestAttempt: null,
    topRole: null,
    gap: null,
    activeRoadmap: null,
    roadmapProgress: 0,
    nextTasks: [],
    companionSummary: {
      xp: 0,
      streak: 0,
      level: { name: 'Baby' },
      achievements: []
    }
  };

  const profileHtml = await ejs.renderFile(path.join(viewsDirectory, 'profile.ejs'), {
    ...common,
    title: 'Profile',
    completion: 0,
    successMessage: ''
  });
  const editHtml = await ejs.renderFile(path.join(viewsDirectory, 'profile-edit.ejs'), {
    ...common,
    title: 'Edit Profile',
    formData: { fullName: 'Student Name' },
    errors: [],
    successMessage: ''
  });
  const dashboardHtml = await ejs.renderFile(path.join(viewsDirectory, 'dashboard.ejs'), {
    ...common,
    title: 'Dashboard',
    completion: 0
  });

  assert.match(profileHtml, /Let’s build your student profile/);
  assert.match(editHtml, /Save personal, academic, and career details/);
  assert.match(dashboardHtml, /Complete your profile/);
});

test('edit form safely renders validation failures and saved repeated profile data', async () => {
  const editPath = path.resolve(__dirname, '../views/pages/profile-edit.ejs');
  const profile = {
    fullName: 'Student Name',
    phone: '555-0100',
    dateOfBirth: new Date('2000-01-01T00:00:00.000Z'),
    skills: [{
      _id: new mongoose.Types.ObjectId(),
      name: 'JavaScript',
      category: 'technical',
      proficiencyLevel: 'advanced',
      yearsOfExperience: 3
    }],
    certifications: [{
      _id: new mongoose.Types.ObjectId(),
      certificateName: 'Web Certificate',
      issuingOrganization: 'Example Organization',
      issueDate: new Date('2024-01-01T00:00:00.000Z'),
      credentialUrl: ''
    }],
    projects: [{
      _id: new mongoose.Types.ObjectId(),
      title: 'Portfolio',
      description: 'A project description.',
      technologies: ['Node.js'],
      projectUrl: '',
      completionDate: new Date('2024-02-01T00:00:00.000Z'),
      projectStatus: 'completed'
    }]
  };

  const html = await ejs.renderFile(editPath, {
    title: 'Edit Profile',
    isAuthenticated: true,
    currentUser: { fullName: 'Student Name' },
    profile,
    formData: { ...profile, dateOfBirth: 'not-a-date' },
    errors: ['Date of birth must be a valid date.'],
    successMessage: ''
  });

  assert.match(html, /Date of birth must be a valid date/);
  assert.match(html, /JavaScript/);
  assert.match(html, /Web Certificate/);
  assert.match(html, /Portfolio/);
});
