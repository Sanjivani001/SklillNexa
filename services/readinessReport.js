const buildReadinessReport = ({
  profile,
  profileCompletion,
  approvedSkills,
  attempts,
  roles,
  gap,
  roadmapProgress,
  hasRoadmap
}) => {
  const assessmentAverage = attempts.length
    ? Math.round(attempts.reduce((sum, attempt) => sum + attempt.percentage, 0) / attempts.length)
    : null;
  const requiredSkills = gap ? gap.gaps.length : 0;
  const presentSkills = gap ? gap.gaps.filter((item) => !item.isMissing).length : 0;
  const skillCoverage = requiredSkills ? Math.round((presentSkills / requiredSkills) * 100) : null;
  const projectCount = profile ? profile.projects.length : 0;
  const certificationCount = profile ? profile.certifications.length : 0;
  const evidenceScore = Math.min(100, (projectCount + certificationCount) * 25);
  const dimensions = [
    { key: 'Profile completion', weight: 20, score: profileCompletion },
    { key: 'Listed skill coverage for the leading role', weight: 20, score: skillCoverage },
    { key: 'Assessment performance', weight: 25, score: assessmentAverage },
    { key: 'Gap closure for the leading role', weight: 15, score: gap ? 100 - gap.overallGap : null },
    { key: 'Learning roadmap completion', weight: 10, score: hasRoadmap ? roadmapProgress : null },
    { key: 'Project and certification evidence', weight: 10, score: evidenceScore }
  ].filter((dimension) => dimension.score !== null && Number.isFinite(dimension.score));
  const weightTotal = dimensions.reduce((sum, dimension) => sum + dimension.weight, 0);
  const score = weightTotal
    ? Math.round(dimensions.reduce((sum, dimension) => sum + dimension.score * dimension.weight, 0) / weightTotal)
    : 0;
  const reportDimensions = dimensions.map((dimension) => ({
    ...dimension,
    effectiveWeight: Math.round((dimension.weight / weightTotal) * 100)
  }));

  const strengths = [];
  const advancedSkills = approvedSkills.filter((skill) => ['advanced', 'expert'].includes(skill.proficiencyLevel));
  if (advancedSkills.length) strengths.push(`Approved skills demonstrated at advanced or expert level: ${advancedSkills.map((skill) => skill.name).join(', ')}.`);
  if (assessmentAverage !== null) strengths.push(`Average of ${attempts.length} saved assessment${attempts.length === 1 ? '' : 's'}: ${assessmentAverage}%.`);
  if (projectCount) strengths.push(`${projectCount} saved project${projectCount === 1 ? '' : 's'} provide practical evidence.`);
  if (certificationCount) strengths.push(`${certificationCount} certification${certificationCount === 1 ? '' : 's'} listed on the profile.`);
  if (!strengths.length) strengths.push('Your profile is ready to build on. Add evidence and complete an assessment to identify current strengths.');

  const improvements = gap
    ? gap.gaps.filter((item) => item.isMissing || item.needsImprovement).slice(0, 5)
    : [];
  const nextSteps = [];
  if (!profile || profileCompletion < 100) nextSteps.push('Complete the missing sections of your student profile.');
  if (!attempts.length) nextSteps.push('Take a skill assessment to establish a measured baseline.');
  if (improvements.length) nextSteps.push(`Prioritize ${improvements.slice(0, 3).map((item) => item.name).join(', ')} in your learning roadmap.`);
  if (!projectCount) nextSteps.push('Add a project that demonstrates one of your target-role skills.');
  if (!certificationCount) nextSteps.push('Add relevant certifications if you have earned them.');
  if (hasRoadmap && roadmapProgress < 100) nextSteps.push('Continue with the next incomplete roadmap task.');
  if (!nextSteps.length) nextSteps.push('Review your roadmap and keep your profile evidence current.');

  return {
    score,
    dimensions: reportDimensions,
    assessmentAverage,
    skillCoverage,
    strengths,
    improvements,
    nextSteps,
    recommendedRoles: (roles || []).slice(0, 5),
    approvedSkills,
    profile
  };
};

module.exports = { buildReadinessReport };
