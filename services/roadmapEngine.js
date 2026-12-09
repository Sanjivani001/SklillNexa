const RESOURCE_MAP = {
  JavaScript: { name: 'MDN JavaScript Guide', url: 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide' },
  Python: { name: 'Python Official Tutorial', url: 'https://docs.python.org/3/tutorial/' },
  Java: { name: 'Oracle Java Tutorials', url: 'https://docs.oracle.com/javase/tutorial/' },
  HTML: { name: 'MDN HTML Guide', url: 'https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/Structuring_content' },
  CSS: { name: 'MDN CSS Guide', url: 'https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/Styling_basics' },
  'Node.js': { name: 'Node.js Official Documentation', url: 'https://nodejs.org/en/learn/getting-started/introduction-to-nodejs' },
  'Express.js': { name: 'Express Official Guide', url: 'https://expressjs.com/en/starter/installing.html' },
  MongoDB: { name: 'MongoDB University', url: 'https://learn.mongodb.com/' },
  'SQL fundamentals': { name: 'SQLBolt Lessons', url: 'https://sqlbolt.com/' },
  'React fundamentals': { name: 'React Official Learn', url: 'https://react.dev/learn' },
  'Data Structures and Algorithms': { name: 'freeCodeCamp JavaScript Algorithms', url: 'https://www.freecodecamp.org/learn/javascript-algorithms-and-data-structures-v8/' },
  'communication skills': { name: 'freeCodeCamp Communication Resources', url: 'https://www.freecodecamp.org/news/tag/communication/' }
};

const buildRoadmapTasks = (targetRole, gapResult) => {
  const tasks = [];
  gapResult.gaps.forEach((gap) => {
    if (!gap.isMissing && !gap.needsImprovement) return;
    const resource = RESOURCE_MAP[gap.name] || {
      name: 'freeCodeCamp Learning Library',
      url: 'https://www.freecodecamp.org/learn/'
    };
    const levels = gap.level === 'intermediate'
      ? ['intermediate','advanced']
      : gap.level === 'beginner'
        ? ['beginner','intermediate']
        : ['beginner','intermediate','advanced'];
    levels.forEach((level, index) => {
      const minutes = level === 'beginner' ? 60 : level === 'intermediate' ? 90 : 120;
      tasks.push({
        title: `${level[0].toUpperCase() + level.slice(1)} ${gap.name}`,
        topic: gap.name,
        level,
        learningObjective: `Build and demonstrate ${level}-level understanding of ${gap.name} for ${targetRole}.`,
        estimatedMinutes: minutes,
        resourceName: resource.name,
        resourceUrl: resource.url,
        exercise: level === 'beginner'
          ? `Complete one guided exercise using ${gap.name}, then explain the result.`
          : level === 'intermediate'
            ? `Create a small ${gap.name} feature and add a short implementation note.`
            : `Build a portfolio-quality mini-project section that demonstrates ${gap.name} independently.`,
        completed: false,
        prerequisites: index === 0 ? [] : [`${levels[index - 1][0].toUpperCase() + levels[index - 1].slice(1)} ${gap.name}`]
      });
    });
  });
  const orderedTasks = tasks.sort((a, b) => {
    const rank = { beginner: 0, intermediate: 1, advanced: 2 };
    return rank[a.level] - rank[b.level] || a.topic.localeCompare(b.topic);
  });
  return orderedTasks.map((task, index) => ({
    ...task,
    weekNumber: Math.floor(index / 5) + 1,
    dayNumber: (index % 5) + 1
  }));
};

module.exports = { buildRoadmapTasks, RESOURCE_MAP };
