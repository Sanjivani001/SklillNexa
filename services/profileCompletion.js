const PLACEHOLDER_VALUES = new Set([
  'n/a',
  'na',
  'none',
  'not applicable',
  'not provided',
  'unknown',
  'select',
  'select one',
  'choose',
  'choose one',
  'your answer',
  'your name',
  'enter here',
  'tbd',
  'to be decided',
  'to be added',
  '-',
  '--',
  '—',
  '...'
]);

const hasMeaningfulValue = (value) => {
  if (value === null || value === undefined) {
    return false;
  }

  if (Array.isArray(value)) {
    return value.some(hasMeaningfulValue);
  }

  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    return normalized.length > 0 &&
      !PLACEHOLDER_VALUES.has(normalized) &&
      !normalized.startsWith('select ') &&
      !normalized.startsWith('choose ');
  }

  return true;
};

const hasMeaningfulEntry = (entries, requiredFields) => (
  Array.isArray(entries) &&
  entries.some((entry) => (
    entry && requiredFields.every((field) => hasMeaningfulValue(entry[field]))
  ))
);

const sectionProgress = (values, weight) => {
  const completed = values.filter(hasMeaningfulValue).length;
  return (completed / values.length) * weight;
};

const calculateProfileCompletion = (profile) => {
  if (!profile) {
    return 0;
  }

  const score =
    sectionProgress([
      profile.fullName,
      profile.phone,
      profile.location,
      profile.professionalBio
    ], 20) +
    sectionProgress([
      profile.institution,
      profile.degree,
      profile.fieldOfStudy,
      profile.graduationYear,
      profile.currentAcademicYear,
      profile.academicStatus
    ], 20) +
    (hasMeaningfulEntry(profile.skills, ['name', 'category', 'proficiencyLevel']) ? 20 : 0) +
    sectionProgress([
      profile.preferredCareerDomains,
      profile.preferredJobRoles,
      profile.preferredWorkMode,
      profile.careerGoals
    ], 15) +
    (hasMeaningfulEntry(profile.certifications, ['certificateName', 'issuingOrganization']) ? 10 : 0) +
    (hasMeaningfulEntry(profile.projects, ['title', 'description', 'projectStatus']) ? 15 : 0);

  return Math.round(score);
};

module.exports = {
  calculateProfileCompletion
};
