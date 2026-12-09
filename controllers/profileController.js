const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const { validationResult } = require('express-validator');
const StudentProfile = require('../models/StudentProfile');
const { calculateProfileCompletion } = require('../services/profileCompletion');

const WORK_MODES = ['remote', 'hybrid', 'onsite', 'flexible'];
const ACADEMIC_STATUSES = ['studying', 'graduated', 'seeking', 'other'];
const SKILL_CATEGORIES = ['technical', 'soft'];
const PROFICIENCY_LEVELS = ['beginner', 'intermediate', 'advanced', 'expert', 'not_assessed'];
const PROJECT_STATUSES = ['ongoing', 'completed', 'paused'];
const SUCCESS_MESSAGES = {
  profile: 'Your profile has been saved.',
  skills: 'Your skills have been saved.',
  certifications: 'Your certifications have been saved.',
  projects: 'Your projects have been saved.',
  removed: 'The item has been removed.'
};

const getUserId = (req) => req.session.userId;

const reportUnexpectedError = (error, next, action) => {
  console.error(`Profile ${action} failed:`, error.message);
  return next(new Error(`Unable to ${action} right now. Please try again.`));
};

const findOrCreateProfile = async (req) => {
  const userId = getUserId(req);
  let profile = await StudentProfile.findOne({ user: userId });

  if (!profile) {
    profile = new StudentProfile({
      user: userId,
      fullName: req.session.user && req.session.user.fullName
        ? req.session.user.fullName
        : ''
    });
  }

  return profile;
};

const renderEdit = (res, options = {}) => {
  const profile = options.profile || null;
  const user = res.locals.currentUser;

  return res.status(options.statusCode || 200).render('pages/profile-edit', {
    title: 'SkillNexa | Edit Profile',
    profile,
    formData: options.formData || profile || {
      fullName: user ? user.fullName : ''
    },
    errors: options.errors || [],
    successMessage: options.successMessage || ''
  });
};

const routeErrors = (req) => validationResult(req).array().map((error) => error.msg);

const readText = (value, label, maxLength, errors, required = false) => {
  if (value === undefined || value === null || value === '') {
    if (required) {
      errors.push(`${label} is required.`);
    }

    return '';
  }

  if (typeof value !== 'string') {
    errors.push(`${label} must be plain text.`);
    return '';
  }

  const normalized = value.trim();

  if (normalized.length > maxLength) {
    errors.push(`${label} must be ${maxLength} characters or fewer.`);
  }

  if (required && !normalized) {
    errors.push(`${label} is required.`);
  }

  return normalized;
};

const parseDate = (value, label, errors, options = {}) => {
  const normalized = readText(value, label, 10, errors);

  if (!normalized) {
    return undefined;
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized)) {
    errors.push(`${label} must be a valid date.`);
    return undefined;
  }

  const date = new Date(`${normalized}T00:00:00.000Z`);

  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== normalized) {
    errors.push(`${label} must be a valid date.`);
    return undefined;
  }

  if (options.noFuture && date > new Date()) {
    errors.push(`${label} cannot be in the future.`);
  }

  return date;
};

const parseList = (value, label, errors, options = {}) => {
  if (value === undefined || value === null || value === '') {
    return [];
  }

  const values = Array.isArray(value) ? value : [value];

  if (!values.every((item) => typeof item === 'string')) {
    errors.push(`${label} must contain text values.`);
    return [];
  }

  const items = values
    .flatMap((item) => item.split(/[,\n]/))
    .map((item) => item.trim())
    .filter(Boolean);

  const maxItems = options.maxItems || 20;
  const maxLength = options.maxLength || 100;

  if (items.length > maxItems) {
    errors.push(`${label} can contain at most ${maxItems} items.`);
  }

  if (items.some((item) => item.length > maxLength)) {
    errors.push(`Each ${label.toLowerCase()} item must be ${maxLength} characters or fewer.`);
  }

  return [...new Set(items)].slice(0, maxItems);
};

const isSafeWebUrl = (value) => {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch (error) {
    return false;
  }
};

const isExistingLocalImage = (value) => {
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('\\')) {
    return false;
  }

  let decodedPath;

  try {
    decodedPath = decodeURIComponent(value.split('?')[0].split('#')[0]);
  } catch (error) {
    return false;
  }

  const publicRoot = path.resolve(__dirname, '../public');
  const filePath = path.resolve(publicRoot, `.${decodedPath}`);
  const isWithinPublic = filePath.startsWith(`${publicRoot}${path.sep}`);
  const isImage = /\.(?:avif|gif|jpe?g|png|svg|webp)$/i.test(filePath);

  return isWithinPublic && isImage && fs.existsSync(filePath) && fs.statSync(filePath).isFile();
};

const parseWebUrl = (value, label, errors, maxLength = 500) => {
  const normalized = readText(value, label, maxLength, errors);

  if (normalized && !isSafeWebUrl(normalized)) {
    errors.push(`${label} must be a valid http or https URL.`);
  }

  return normalized;
};

const parseProfilePicture = (value, errors) => {
  const normalized = readText(value, 'Profile picture', 500, errors);

  if (normalized && !isSafeWebUrl(normalized) && !isExistingLocalImage(normalized)) {
    errors.push('Profile picture must be an http or https URL or an existing public image path.');
  }

  return normalized;
};

const profileFormData = (req, errors) => {
  const data = {};
  const fullName = readText(req.body.fullName, 'Full name', 100, errors, true);

  if (fullName.length < 2) {
    errors.push('Full name must be at least 2 characters long.');
  }

  data.fullName = fullName;
  data.phone = readText(req.body.phone, 'Phone', 30, errors);
  data.location = readText(req.body.location, 'Location', 120, errors);
  data.dateOfBirth = parseDate(req.body.dateOfBirth, 'Date of birth', errors, { noFuture: true });
  data.professionalBio = readText(req.body.professionalBio, 'Professional bio', 1000, errors);
  data.profilePicture = parseProfilePicture(req.body.profilePicture, errors);
  data.institution = readText(req.body.institution, 'Institution', 160, errors);
  data.degree = readText(req.body.degree, 'Degree', 120, errors);
  data.fieldOfStudy = readText(req.body.fieldOfStudy, 'Field of study', 120, errors);
  data.currentAcademicYear = readText(req.body.currentAcademicYear, 'Current academic year', 60, errors);
  data.gpaOrPercentage = readText(req.body.gpaOrPercentage, 'GPA or percentage', 30, errors);
  data.careerGoals = readText(req.body.careerGoals, 'Career goals', 1000, errors);
  data.preferredCareerDomains = parseList(
    req.body.preferredCareerDomains,
    'Career domains',
    errors
  );
  data.preferredJobRoles = parseList(
    req.body.preferredJobRoles,
    'Job roles',
    errors
  );

  const graduationYear = readText(req.body.graduationYear, 'Graduation year', 4, errors);
  data.graduationYear = undefined;

  if (graduationYear) {
    const year = Number(graduationYear);
    const latestYear = new Date().getFullYear() + 20;

    if (!Number.isInteger(year) || year < 1900 || year > latestYear) {
      errors.push(`Graduation year must be between 1900 and ${latestYear}.`);
    } else {
      data.graduationYear = year;
    }
  }

  const academicStatus = readText(req.body.academicStatus, 'Academic status', 20, errors);
  const workMode = readText(req.body.preferredWorkMode, 'Preferred work mode', 20, errors);

  if (academicStatus && !ACADEMIC_STATUSES.includes(academicStatus)) {
    errors.push('Choose a valid academic status.');
  }

  if (workMode && !WORK_MODES.includes(workMode)) {
    errors.push('Choose a valid preferred work mode.');
  }

  data.academicStatus = academicStatus;
  data.preferredWorkMode = workMode;

  return data;
};

const valuesForField = (body, field) => {
  const value = body[field];
  if (value === undefined) {
    return [];
  }

  return Array.isArray(value) ? value : [value];
};

const getRows = (body, fields, errors) => {
  const values = {};
  let rowCount = 0;

  fields.forEach((field) => {
    values[field] = valuesForField(body, field);
    rowCount = Math.max(rowCount, values[field].length);
  });

  if (rowCount > 15) {
    errors.push('You can submit at most 15 items at a time.');
    return [];
  }

  return Array.from({ length: rowCount }, (_, index) => {
    const row = {};

    fields.forEach((field) => {
      row[field] = values[field][index];
    });

    return row;
  });
};

const rowHasValues = (row) => Object.values(row).some((value) => (
  value !== undefined && value !== null && String(value).trim() !== ''
));

const parseExperience = (value, errors) => {
  const normalized = readText(value, 'Years of experience', 5, errors);

  if (!normalized) {
    return undefined;
  }

  const years = Number(normalized);

  if (!Number.isFinite(years) || years < 0 || years > 80) {
    errors.push('Years of experience must be between 0 and 80.');
    return undefined;
  }

  return years;
};

const parseCollectionEntry = (type, row, errors) => {
  if (type === 'skills') {
    const name = readText(row.name, 'Skill name', 80, errors, true);
    const category = readText(row.category, 'Skill category', 20, errors, true);
    const proficiencyLevel = readText(row.proficiencyLevel, 'Proficiency level', 20, errors, true);

    if (category && !SKILL_CATEGORIES.includes(category)) {
      errors.push('Choose a valid skill category.');
    }

    if (proficiencyLevel && !PROFICIENCY_LEVELS.includes(proficiencyLevel)) {
      errors.push('Choose a valid proficiency level.');
    }

    return {
      name,
      category,
      proficiencyLevel,
      yearsOfExperience: parseExperience(row.yearsOfExperience, errors)
    };
  }

  if (type === 'certifications') {
    return {
      certificateName: readText(row.certificateName, 'Certificate name', 120, errors, true),
      issuingOrganization: readText(
        row.issuingOrganization,
        'Issuing organization',
        120,
        errors,
        true
      ),
      issueDate: parseDate(row.issueDate, 'Issue date', errors, { noFuture: true }),
      credentialUrl: parseWebUrl(row.credentialUrl, 'Credential URL', errors)
    };
  }

  const technologies = parseList(row.technologies, 'Technologies', errors, {
    maxItems: 20,
    maxLength: 60
  });

  return {
    title: readText(row.title, 'Project title', 120, errors, true),
    description: readText(row.description, 'Project description', 2000, errors, true),
    technologies,
    projectUrl: parseWebUrl(row.projectUrl, 'Project URL', errors),
    completionDate: parseDate(row.completionDate, 'Completion date', errors, { noFuture: true }),
    projectStatus: readText(row.projectStatus, 'Project status', 20, errors, true)
  };
};

const saveCollection = async (req, res, next, type, fields, idField) => {
  let profile;

  try {
    profile = await findOrCreateProfile(req);
    const errors = routeErrors(req);
    const rows = getRows(req.body, fields, errors);
    let updatedCount = 0;
    const updatedIds = new Set();

    rows.forEach((row) => {
      if (!rowHasValues(row)) {
        return;
      }

      const entryErrors = [];
      const entry = parseCollectionEntry(type, row, entryErrors);
      errors.push(...entryErrors);

      if (!entryErrors.length) {
        const itemId = row[idField] ? String(row[idField]).trim() : '';

        if (itemId) {
          if (!mongoose.Types.ObjectId.isValid(itemId) || updatedIds.has(itemId)) {
            errors.push('One or more selected items are invalid.');
            return;
          }

          updatedIds.add(itemId);
          const existingEntry = profile[type].id(itemId);

          if (!existingEntry) {
            errors.push('The selected item was not found in your profile.');
            return;
          }

          existingEntry.set(entry);
        } else {
          profile[type].push(entry);
        }

        updatedCount += 1;
      }
    });

    if (updatedCount === 0 && errors.length === 0) {
      errors.push('Enter at least one item before saving.');
    }

    if (errors.length) {
      return renderEdit(res, { profile, errors, statusCode: 400 });
    }

    await profile.save();
    return res.redirect(`/profile?success=${type}`);
  } catch (error) {
    if (profile && error.name === 'ValidationError') {
      return renderEdit(res, {
        profile,
        errors: Object.values(error.errors).map((item) => item.message),
        statusCode: 400
      });
    }

    return reportUnexpectedError(error, next, `save ${type}`);
  }
};

const deleteCollectionItem = async (req, res, next, type, idParam) => {
  try {
    const itemId = req.params[idParam];

    if (!mongoose.Types.ObjectId.isValid(itemId)) {
      return res.status(404).render('errors/404', {
        title: 'SkillNexa | Not Found',
        statusCode: 404,
        message: 'The requested profile item was not found.'
      });
    }

    const profile = await StudentProfile.findOne({ user: getUserId(req) });
    const item = profile && profile[type].id(itemId);

    if (!item) {
      return res.status(404).render('errors/404', {
        title: 'SkillNexa | Not Found',
        statusCode: 404,
        message: 'The requested profile item was not found.'
      });
    }

    profile[type].pull(item._id);
    await profile.save();
    return res.redirect('/profile?success=removed');
  } catch (error) {
    return reportUnexpectedError(error, next, 'remove a profile item');
  }
};

exports.getProfile = async (req, res, next) => {
  try {
    const profile = await StudentProfile.findOne({ user: getUserId(req) });
    const successMessage = SUCCESS_MESSAGES[req.query.success] || '';

    return res.render('pages/profile', {
      title: 'SkillNexa | Student Profile',
      profile,
      completion: calculateProfileCompletion(profile),
      successMessage
    });
  } catch (error) {
    return reportUnexpectedError(error, next, 'load your profile');
  }
};

exports.getEditProfile = async (req, res, next) => {
  try {
    const profile = await StudentProfile.findOne({ user: getUserId(req) });
    return renderEdit(res, { profile });
  } catch (error) {
    return reportUnexpectedError(error, next, 'load your profile editor');
  }
};

exports.saveProfile = async (req, res, next) => {
  let profile;

  try {
    profile = await findOrCreateProfile(req);
    const errors = routeErrors(req);
    const data = profileFormData(req, errors);

    if (errors.length) {
      return renderEdit(res, {
        profile,
        formData: req.body,
        errors: [...new Set(errors)],
        statusCode: 400
      });
    }

    Object.assign(profile, data);
    await profile.save();
    return res.redirect('/profile?success=profile');
  } catch (error) {
    if (error.code === 11000) {
      return renderEdit(res, {
        profile,
        errors: ['A profile already exists for this account. Refresh the page and try again.'],
        statusCode: 409
      });
    }

    if (profile && error.name === 'ValidationError') {
      return renderEdit(res, {
        profile,
        formData: req.body,
        errors: Object.values(error.errors).map((item) => item.message),
        statusCode: 400
      });
    }

    return reportUnexpectedError(error, next, 'save your profile');
  }
};

exports.saveSkills = (req, res, next) => saveCollection(
  req,
  res,
  next,
  'skills',
  ['skillId', 'name', 'category', 'proficiencyLevel', 'yearsOfExperience'],
  'skillId'
);

exports.deleteSkill = (req, res, next) => deleteCollectionItem(
  req,
  res,
  next,
  'skills',
  'skillId'
);

exports.saveCertifications = (req, res, next) => saveCollection(
  req,
  res,
  next,
  'certifications',
  ['certificateId', 'certificateName', 'issuingOrganization', 'issueDate', 'credentialUrl'],
  'certificateId'
);

exports.deleteCertification = (req, res, next) => deleteCollectionItem(
  req,
  res,
  next,
  'certifications',
  'certificateId'
);

exports.saveProjects = (req, res, next) => saveCollection(
  req,
  res,
  next,
  'projects',
  ['projectId', 'title', 'description', 'technologies', 'projectUrl', 'completionDate', 'projectStatus'],
  'projectId'
);

exports.deleteProject = (req, res, next) => deleteCollectionItem(
  req,
  res,
  next,
  'projects',
  'projectId'
);
