const { getLevel } = require('./activityProgress');

const buildPandaReply = (message, context) => {
  const question = String(message || '').trim().toLowerCase();
  const frustrated = /\b(stressed|tired|overwhelmed|can't|cannot|hard|ugh|frustrated)\b/.test(question);
  if (/^(hi|hello|hey|good morning|good evening)\b/.test(question)) {
    return {
      mood: 'waving',
      text: `Hi${context.name ? `, ${context.name}` : ''}! I'm NexaPanda. I can help you explore your saved progress, career matches, skill gaps, and next learning steps.`
    };
  }
  if (frustrated) {
    return {
      mood: 'grumpy',
      text: `It's okay to take this one step at a time${context.nextTask ? `. Your next option is “${context.nextTask}”` : ''}. No pressure—your streak or score does not define your progress. Want to look at your roadmap together?`
    };
  }
  if (/progress|dashboard|complete|xp|level|streak/.test(question)) {
    return {
      mood: 'happy',
      text: `Your saved profile is ${context.profileCompletion}% complete. You have ${context.skillCount} profile skills, ${context.assessmentCount} submitted assessment${context.assessmentCount === 1 ? '' : 's'}, ${context.xp} XP, and a ${context.streak}-day current learning streak. NexaPanda is at ${getLevel(context.xp).name} level.`
    };
  }
  if (/career|role|recommend/.test(question)) {
    return {
      mood: 'excited',
      text: context.topRole
        ? `Your current top rule-based match is ${context.topRole.roleName} at ${context.topRole.matchPercentage}%. ${context.topRole.explanation}`
        : 'I could not find a saved career match yet. Add profile skills or complete an assessment, then check Career Recommendations.'
    };
  }
  if (/gap|missing|improve|weak skill/.test(question)) {
    return {
      mood: 'curious',
      text: context.gap
        ? `For ${context.gap.roleName}, your current estimated gap is ${context.gap.overallGap}%. ${context.gap.gaps.slice(0, 3).map((gap) => `${gap.name}: ${gap.current}, ${gap.priority.toLowerCase()} priority`).join('; ')}.`
        : 'Choose a target role in Skill Gap Analysis to see the required skills and current gaps.'
    };
  }
  if (/assessment|score|quiz/.test(question)) {
    return {
      mood: 'happy',
      text: context.latestAttempt
        ? `Your latest saved assessment was ${context.latestAttempt.skill}: ${context.latestAttempt.score}/${context.latestAttempt.total} (${context.latestAttempt.percentage}%), assessed as ${context.latestAttempt.proficiencyLevel}.`
        : 'You have no submitted assessments yet. Pick a skill and difficulty on the Assessments page to get started.'
    };
  }
  if (/roadmap|learn|task|next/.test(question)) {
    return {
      mood: 'curious',
      text: context.nextTask
        ? `Your next incomplete roadmap step is “${context.nextTask}”. It is part of your saved plan; take it at a pace that works for you.`
        : 'There are no incomplete tasks in your current roadmap. You can choose a target role or review your skill gaps for a new plan.'
    };
  }
  if (/skill/.test(question)) {
    return {
      mood: 'happy',
      text: context.skills.length
        ? `Your profile currently lists: ${context.skills.slice(0, 8).join(', ')}. Resume-detected skills are only included after you approve them.`
        : 'There are no skills in your profile yet. You can add them in Profile or review extracted skills on the Resume page.'
    };
  }
  if (/academic|degree|institution|study|university|graduat/.test(question)) {
    return {
      mood: 'curious',
      text: context.academicSummary
        ? `Your saved academic summary is: ${context.academicSummary}.`
        : 'I do not see academic details saved in your profile yet. You can add them on the Profile page.'
    };
  }
  if (/project|certification|certificate/.test(question)) {
    const details = [
      context.projects.length ? `projects: ${context.projects.join(', ')}` : '',
      context.certifications.length ? `certifications: ${context.certifications.join(', ')}` : ''
    ].filter(Boolean);
    return {
      mood: 'happy',
      text: details.length
        ? `Your saved profile lists ${details.join('; ')}.`
        : 'No projects or certifications are listed in your profile yet. Add only items you have actually completed or earned.'
    };
  }
  if (/resume/.test(question)) {
    return {
      mood: 'curious',
      text: `You have ${context.resumeCount} saved resume${context.resumeCount === 1 ? '' : 's'}; ${context.extractedResumeCount} have selectable text extracted. I do not read or repeat private resume text in chat.`
    };
  }
  return {
    mood: 'happy',
    text: 'I can answer questions about your saved progress, assessment scores, career recommendations, skill gaps, and roadmap. What would you like to explore?'
  };
};

module.exports = { buildPandaReply };
