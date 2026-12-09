const express = require('express');
const { body } = require('express-validator');
const { isAuthenticated } = require('../middleware/auth');
const profileController = require('../controllers/profileController');

const router = express.Router();

const stringField = (field, maxLength) => body(field)
  .custom((value) => {
    if (value === undefined || value === null) {
      return true;
    }

    const values = Array.isArray(value) ? value : [value];
    return values.every((item) => (
      typeof item === 'string' && item.trim().length <= maxLength
    ));
  })
  .withMessage('Please check the submitted text fields.');

const profileValidation = [
  stringField('fullName', 100),
  stringField('phone', 30),
  stringField('location', 120),
  stringField('dateOfBirth', 10),
  stringField('professionalBio', 1000),
  stringField('profilePicture', 500),
  stringField('institution', 160),
  stringField('degree', 120),
  stringField('fieldOfStudy', 120),
  stringField('graduationYear', 4),
  stringField('currentAcademicYear', 60),
  stringField('gpaOrPercentage', 30),
  stringField('academicStatus', 20),
  stringField('preferredCareerDomains', 2000),
  stringField('preferredJobRoles', 2000),
  stringField('preferredWorkMode', 20),
  stringField('careerGoals', 1000)
];

const skillValidation = [
  stringField('skillId', 30),
  stringField('name', 80),
  stringField('category', 20),
  stringField('proficiencyLevel', 20),
  stringField('yearsOfExperience', 5)
];

const certificationValidation = [
  stringField('certificateId', 30),
  stringField('certificateName', 120),
  stringField('issuingOrganization', 120),
  stringField('issueDate', 10),
  stringField('credentialUrl', 500)
];

const projectValidation = [
  stringField('projectId', 30),
  stringField('title', 120),
  stringField('description', 2000),
  stringField('technologies', 2000),
  stringField('projectUrl', 500),
  stringField('completionDate', 10),
  stringField('projectStatus', 20)
];

router.use(isAuthenticated);

router.get('/', profileController.getProfile);
router.get('/edit', profileController.getEditProfile);
router.post('/', profileValidation, profileController.saveProfile);
router.post('/skills', skillValidation, profileController.saveSkills);
router.post('/skills/:skillId/delete', profileController.deleteSkill);
router.post('/certifications', certificationValidation, profileController.saveCertifications);
router.post(
  '/certifications/:certificateId/delete',
  profileController.deleteCertification
);
router.post('/projects', projectValidation, profileController.saveProjects);
router.post('/projects/:projectId/delete', profileController.deleteProject);

module.exports = router;
