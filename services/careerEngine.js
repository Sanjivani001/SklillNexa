const ROLE_WEIGHTS = {
  'Frontend Developer': ['HTML','CSS','JavaScript','React fundamentals','communication skills'],
  'Backend Developer': ['Node.js','Express.js','MongoDB','JavaScript','SQL fundamentals'],
  'Full Stack Developer': ['HTML','CSS','JavaScript','Node.js','Express.js','MongoDB','React fundamentals'],
  'Java Developer': ['Java','Data Structures and Algorithms','SQL fundamentals','communication skills'],
  'Python Developer': ['Python','Data Structures and Algorithms','SQL fundamentals','communication skills'],
  'Data Analyst': ['SQL fundamentals','Python','Data Structures and Algorithms','communication skills'],
  'Data Scientist': ['Python','Data Structures and Algorithms','SQL fundamentals','communication skills'],
  'AI/ML Engineer': ['Python','Data Structures and Algorithms','JavaScript','communication skills'],
  'Cloud Engineer': ['Linux','Python','Node.js','SQL fundamentals','communication skills'],
  'DevOps Engineer': ['Linux','Git','Python','Node.js','communication skills'],
  'Cybersecurity Analyst': ['Python','Linux','Networking','communication skills'],
  'Software Tester': ['JavaScript','Python','communication skills','SQL fundamentals'],
  'UI/UX Designer': ['HTML','CSS','Communication','Figma','communication skills']
};

const proficiencyScore = (level) => ({
  not_assessed: 0.35,
  beginner: 0.55,
  intermediate: 0.8,
  advanced: 1,
  expert: 1
}[level] || 0.35);

const normalize = (value) => String(value || '').trim().toLowerCase();

const careerRoles = () => Object.keys(ROLE_WEIGHTS);

const recommendRoles = (profile, attempts = []) => {
  const skills = (profile && profile.skills) || [];
  const interestText = [
    ...(profile && profile.preferredCareerDomains || []),
    ...(profile && profile.preferredJobRoles || [])
  ].map(normalize).join(' ');
  const academicText = [
    profile && profile.fieldOfStudy,
    profile && profile.degree,
    profile && profile.institution
  ].map(normalize).join(' ');
  const projectText = ((profile && profile.projects) || [])
    .flatMap((project) => [project.title, project.description, ...(project.technologies || [])])
    .map(normalize).join(' ');
  const certificationText = ((profile && profile.certifications) || [])
    .map((item) => `${item.certificateName || ''} ${item.issuingOrganization || ''}`)
    .map(normalize).join(' ');

  const skillMap = new Map();
  skills.forEach((skill) => skillMap.set(normalize(skill.name), skill));
  attempts.forEach((attempt) => {
    if (attempt.status === 'submitted') {
      const existing = skillMap.get(normalize(attempt.skill));
      if (!existing) skillMap.set(normalize(attempt.skill), { name: attempt.skill, proficiencyLevel: attempt.proficiencyLevel, assessed: true });
    }
  });

  return careerRoles().map((roleName) => {
    const required = ROLE_WEIGHTS[roleName];
    let skillPoints = 0;
    const matching = [];
    const missing = [];
    const weak = [];

    required.forEach((requiredName) => {
      const skill = skillMap.get(normalize(requiredName));
      if (skill) {
        const levelScore = proficiencyScore(skill.proficiencyLevel);
        skillPoints += levelScore;
        matching.push(requiredName);
        if (skill.proficiencyLevel === 'not_assessed' || skill.proficiencyLevel === 'beginner') weak.push(requiredName);
        else if (skill.proficiencyLevel === 'intermediate') weak.push(requiredName);
      } else {
        missing.push(requiredName);
      }
    });

    let interestBonus = 0;
    const roleTerms = normalize(roleName).split(' ');
    roleTerms.forEach((term) => {
      if (term.length > 3 && interestText.includes(term)) interestBonus += 4;
    });
    let academicBonus = 0;
    if (/computer|software|information|engineering/.test(academicText) && /developer|engineer|data|software/.test(normalize(roleName))) academicBonus = 5;
    let evidenceBonus = projectText || certificationText ? 3 : 0;

    const skillBase = (skillPoints / required.length) * 88;
    const matchPercentage = Math.min(100, Math.round(skillBase + interestBonus + academicBonus + evidenceBonus));
    const supportingEvidence = [
      interestBonus ? 'your saved career interests' : '',
      academicBonus ? 'your academic background' : '',
      evidenceBonus ? 'your listed projects or certifications' : ''
    ].filter(Boolean);
    const explanation = `Rule-based estimate: ${matching.length} of ${required.length} role skills are in your profile or assessment history${supportingEvidence.length ? `, with additional context from ${supportingEvidence.join(', ')}` : ''}. ${missing.length ? `${missing.length} required skill(s) are not currently listed. ` : 'No listed required skill is missing. '}This is an indicative match, not a qualification guarantee.`;
    return { roleName, matchPercentage, matchingSkills: matching, missingSkills: missing, weakSkills: weak, explanation };
  }).sort((a, b) => b.matchPercentage - a.matchPercentage);
};

const buildSkillGap = (profile, attempts, roleName) => {
  const required = ROLE_WEIGHTS[roleName] || [];
  const skillMap = new Map();
  (profile.skills || []).forEach((skill) => skillMap.set(normalize(skill.name), skill));
  attempts.filter((item) => item.status === 'submitted').forEach((attempt) => {
    const existing = skillMap.get(normalize(attempt.skill));
    if (!existing || proficiencyScore(attempt.proficiencyLevel) > proficiencyScore(existing.proficiencyLevel)) {
      skillMap.set(normalize(attempt.skill), { name: attempt.skill, category: attempt.category, proficiencyLevel: attempt.proficiencyLevel, assessed: true });
    }
  });
  const gaps = required.map((name, index) => {
    const skill = skillMap.get(normalize(name));
    const level = skill ? skill.proficiencyLevel : 'missing';
    const isMissing = !skill;
    const needsImprovement = skill && ['not_assessed','beginner','intermediate'].includes(level);
    const gapPercentage = isMissing ? 100 : needsImprovement ? (level === 'intermediate' ? 35 : level === 'beginner' ? 70 : 90) : 0;
    const priority = gapPercentage >= 80 ? 'High' : gapPercentage >= 35 ? 'Medium' : 'Low';
    return { name, current: skill ? level : 'Missing', level, priority, gapPercentage, isMissing, needsImprovement, roleRelevance: required.length - index };
  }).sort((a, b) => b.gapPercentage - a.gapPercentage || b.roleRelevance - a.roleRelevance);
  return { roleName, gaps, overallGap: gaps.length ? Math.round(gaps.reduce((sum, gap) => sum + gap.gapPercentage, 0) / gaps.length) : 0 };
};

module.exports = { ROLE_WEIGHTS, careerRoles, recommendRoles, buildSkillGap, proficiencyScore };
