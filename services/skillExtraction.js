const SKILL_CATEGORIES = [
  'Programming Languages',
  'Frontend Technologies',
  'Backend Technologies',
  'Databases',
  'Frameworks and Libraries',
  'Cloud and DevOps',
  'Data Science and AI/ML',
  'Software Development Tools',
  'Testing Tools',
  'Professional and Soft Skills',
  'Other Technical Skills'
];

const SKILL_DICTIONARY = [
  { name: 'JavaScript', category: 'Programming Languages', aliases: ['JavaScript', 'JS'] },
  { name: 'TypeScript', category: 'Programming Languages', aliases: ['TypeScript', 'TS'] },
  { name: 'Python', category: 'Programming Languages', aliases: ['Python'] },
  { name: 'Java', category: 'Programming Languages', aliases: ['Java'] },
  { name: 'C++', category: 'Programming Languages', aliases: ['C++', 'CPP'] },
  { name: 'C#', category: 'Programming Languages', aliases: ['C#', 'C sharp'] },
  { name: 'C', category: 'Programming Languages', aliases: ['C programming', 'C language'] },
  { name: 'Go', category: 'Programming Languages', aliases: ['Golang'] },
  { name: 'Rust', category: 'Programming Languages', aliases: ['Rust'] },
  { name: 'PHP', category: 'Programming Languages', aliases: ['PHP'] },
  { name: 'Ruby', category: 'Programming Languages', aliases: ['Ruby'] },
  { name: 'Swift', category: 'Programming Languages', aliases: ['Swift'] },
  { name: 'Kotlin', category: 'Programming Languages', aliases: ['Kotlin'] },
  { name: 'Dart', category: 'Programming Languages', aliases: ['Dart'] },
  { name: 'Scala', category: 'Programming Languages', aliases: ['Scala'] },
  { name: 'R', category: 'Programming Languages', aliases: ['R programming', 'R language'] },
  { name: 'Bash', category: 'Programming Languages', aliases: ['Bash', 'Shell scripting'] },
  { name: 'PowerShell', category: 'Programming Languages', aliases: ['PowerShell'] },

  { name: 'HTML', category: 'Frontend Technologies', aliases: ['HTML5', 'HTML'] },
  { name: 'CSS', category: 'Frontend Technologies', aliases: ['CSS3', 'CSS'] },
  { name: 'Tailwind CSS', category: 'Frontend Technologies', aliases: ['Tailwind CSS', 'Tailwind'] },
  { name: 'Bootstrap', category: 'Frontend Technologies', aliases: ['Bootstrap'] },
  { name: 'Sass', category: 'Frontend Technologies', aliases: ['Sass', 'SCSS'] },
  { name: 'Responsive Design', category: 'Frontend Technologies', aliases: ['Responsive Design'] },
  { name: 'Accessibility', category: 'Frontend Technologies', aliases: ['Web Accessibility', 'Accessibility', 'WCAG'] },

  { name: 'Node.js', category: 'Backend Technologies', aliases: ['Node.js', 'NodeJS', 'Node'] },
  { name: 'Express.js', category: 'Backend Technologies', aliases: ['Express.js', 'ExpressJS', 'Express'] },
  { name: 'Django', category: 'Backend Technologies', aliases: ['Django'] },
  { name: 'Flask', category: 'Backend Technologies', aliases: ['Flask'] },
  { name: 'FastAPI', category: 'Backend Technologies', aliases: ['FastAPI'] },
  { name: 'Spring Boot', category: 'Backend Technologies', aliases: ['Spring Boot'] },
  { name: 'Laravel', category: 'Backend Technologies', aliases: ['Laravel'] },
  { name: 'Ruby on Rails', category: 'Backend Technologies', aliases: ['Ruby on Rails', 'Rails'] },
  { name: 'ASP.NET Core', category: 'Backend Technologies', aliases: ['ASP.NET Core', 'ASP.NET'] },
  { name: 'REST API', category: 'Backend Technologies', aliases: ['REST APIs', 'REST API', 'RESTful API'] },
  { name: 'GraphQL', category: 'Backend Technologies', aliases: ['GraphQL'] },
  { name: 'Microservices', category: 'Backend Technologies', aliases: ['Microservices', 'Microservice architecture'] },

  { name: 'MongoDB', category: 'Databases', aliases: ['MongoDB', 'Mongo'] },
  { name: 'PostgreSQL', category: 'Databases', aliases: ['PostgreSQL', 'Postgres', 'Postgre'] },
  { name: 'MySQL', category: 'Databases', aliases: ['MySQL'] },
  { name: 'SQLite', category: 'Databases', aliases: ['SQLite'] },
  { name: 'Redis', category: 'Databases', aliases: ['Redis'] },
  { name: 'Firebase', category: 'Databases', aliases: ['Firebase'] },
  { name: 'DynamoDB', category: 'Databases', aliases: ['DynamoDB'] },

  { name: 'React', category: 'Frameworks and Libraries', aliases: ['ReactJS', 'React.js', 'React'] },
  { name: 'Vue.js', category: 'Frameworks and Libraries', aliases: ['Vue.js', 'VueJS', 'Vue'] },
  { name: 'Angular', category: 'Frameworks and Libraries', aliases: ['Angular'] },
  { name: 'Next.js', category: 'Frameworks and Libraries', aliases: ['Next.js', 'NextJS'] },
  { name: 'Nuxt', category: 'Frameworks and Libraries', aliases: ['Nuxt.js', 'Nuxt'] },
  { name: 'jQuery', category: 'Frameworks and Libraries', aliases: ['jQuery'] },
  { name: 'Redux', category: 'Frameworks and Libraries', aliases: ['Redux'] },
  { name: 'Svelte', category: 'Frameworks and Libraries', aliases: ['Svelte'] },
  { name: 'Spring', category: 'Frameworks and Libraries', aliases: ['Spring Framework'] },
  { name: '.NET', category: 'Frameworks and Libraries', aliases: ['.NET', 'dotnet'] },

  { name: 'AWS', category: 'Cloud and DevOps', aliases: ['Amazon Web Services', 'AWS'] },
  { name: 'Microsoft Azure', category: 'Cloud and DevOps', aliases: ['Microsoft Azure', 'Azure'] },
  { name: 'Google Cloud', category: 'Cloud and DevOps', aliases: ['Google Cloud Platform', 'Google Cloud', 'GCP'] },
  { name: 'Docker', category: 'Cloud and DevOps', aliases: ['Docker'] },
  { name: 'Kubernetes', category: 'Cloud and DevOps', aliases: ['Kubernetes', 'K8s'] },
  { name: 'Terraform', category: 'Cloud and DevOps', aliases: ['Terraform'] },
  { name: 'Jenkins', category: 'Cloud and DevOps', aliases: ['Jenkins'] },
  { name: 'GitHub Actions', category: 'Cloud and DevOps', aliases: ['GitHub Actions'] },
  { name: 'GitLab CI', category: 'Cloud and DevOps', aliases: ['GitLab CI'] },
  { name: 'CI/CD', category: 'Cloud and DevOps', aliases: ['CI/CD', 'continuous integration', 'continuous deployment'] },
  { name: 'Linux', category: 'Cloud and DevOps', aliases: ['Linux'] },
  { name: 'Nginx', category: 'Cloud and DevOps', aliases: ['Nginx'] },

  { name: 'Machine Learning', category: 'Data Science and AI/ML', aliases: ['Machine Learning', 'ML'] },
  { name: 'Deep Learning', category: 'Data Science and AI/ML', aliases: ['Deep Learning'] },
  { name: 'Artificial Intelligence', category: 'Data Science and AI/ML', aliases: ['Artificial Intelligence', 'AI'] },
  { name: 'Natural Language Processing', category: 'Data Science and AI/ML', aliases: ['Natural Language Processing', 'NLP'] },
  { name: 'Computer Vision', category: 'Data Science and AI/ML', aliases: ['Computer Vision'] },
  { name: 'Generative AI', category: 'Data Science and AI/ML', aliases: ['Generative AI', 'GenAI'] },
  { name: 'TensorFlow', category: 'Data Science and AI/ML', aliases: ['TensorFlow'] },
  { name: 'PyTorch', category: 'Data Science and AI/ML', aliases: ['PyTorch'] },
  { name: 'scikit-learn', category: 'Data Science and AI/ML', aliases: ['scikit-learn', 'sklearn'] },
  { name: 'Pandas', category: 'Data Science and AI/ML', aliases: ['Pandas'] },
  { name: 'NumPy', category: 'Data Science and AI/ML', aliases: ['NumPy'] },
  { name: 'Data Analysis', category: 'Data Science and AI/ML', aliases: ['Data Analysis', 'Data Analytics'] },
  { name: 'Data Visualization', category: 'Data Science and AI/ML', aliases: ['Data Visualization'] },

  { name: 'Git', category: 'Software Development Tools', aliases: ['Git'] },
  { name: 'GitHub', category: 'Software Development Tools', aliases: ['GitHub'] },
  { name: 'GitLab', category: 'Software Development Tools', aliases: ['GitLab'] },
  { name: 'Visual Studio Code', category: 'Software Development Tools', aliases: ['Visual Studio Code', 'VS Code'] },
  { name: 'Jira', category: 'Software Development Tools', aliases: ['Jira'] },
  { name: 'Postman', category: 'Software Development Tools', aliases: ['Postman'] },
  { name: 'npm', category: 'Software Development Tools', aliases: ['npm'] },
  { name: 'Yarn', category: 'Software Development Tools', aliases: ['Yarn'] },
  { name: 'Vite', category: 'Software Development Tools', aliases: ['Vite'] },
  { name: 'Webpack', category: 'Software Development Tools', aliases: ['Webpack'] },
  { name: 'Figma', category: 'Software Development Tools', aliases: ['Figma'] },

  { name: 'Jest', category: 'Testing Tools', aliases: ['Jest'] },
  { name: 'Mocha', category: 'Testing Tools', aliases: ['Mocha'] },
  { name: 'Cypress', category: 'Testing Tools', aliases: ['Cypress'] },
  { name: 'Playwright', category: 'Testing Tools', aliases: ['Playwright'] },
  { name: 'Selenium', category: 'Testing Tools', aliases: ['Selenium'] },
  { name: 'JUnit', category: 'Testing Tools', aliases: ['JUnit'] },
  { name: 'pytest', category: 'Testing Tools', aliases: ['pytest'] },
  { name: 'Unit Testing', category: 'Testing Tools', aliases: ['Unit Testing', 'Unit Tests'] },

  { name: 'Communication', category: 'Professional and Soft Skills', aliases: ['Communication', 'Written Communication', 'Verbal Communication'] },
  { name: 'Teamwork', category: 'Professional and Soft Skills', aliases: ['Teamwork', 'Team Work'] },
  { name: 'Leadership', category: 'Professional and Soft Skills', aliases: ['Leadership'] },
  { name: 'Problem Solving', category: 'Professional and Soft Skills', aliases: ['Problem Solving', 'Problem-solving'] },
  { name: 'Critical Thinking', category: 'Professional and Soft Skills', aliases: ['Critical Thinking'] },
  { name: 'Time Management', category: 'Professional and Soft Skills', aliases: ['Time Management'] },
  { name: 'Collaboration', category: 'Professional and Soft Skills', aliases: ['Collaboration'] },
  { name: 'Adaptability', category: 'Professional and Soft Skills', aliases: ['Adaptability'] },
  { name: 'Agile', category: 'Professional and Soft Skills', aliases: ['Agile'] },
  { name: 'Scrum', category: 'Professional and Soft Skills', aliases: ['Scrum'] },

  { name: 'Object-Oriented Programming', category: 'Other Technical Skills', aliases: ['Object-Oriented Programming', 'OOP'] },
  { name: 'Data Structures', category: 'Other Technical Skills', aliases: ['Data Structures'] },
  { name: 'Algorithms', category: 'Other Technical Skills', aliases: ['Algorithms', 'Algorithm Design'] },
  { name: 'Cybersecurity', category: 'Other Technical Skills', aliases: ['Cybersecurity', 'Information Security'] },
  { name: 'Networking', category: 'Other Technical Skills', aliases: ['Computer Networking', 'Networking'] }
];

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const findEvidence = (text, aliases) => {
  let bestMatch = null;

  for (const alias of aliases) {
    const expression = new RegExp(
      `(^|[^\\p{L}\\p{N}])(${escapeRegExp(alias)})(?=$|[^\\p{L}\\p{N}])`,
      'iu'
    );
    const match = expression.exec(text);
    if (!match) {
      continue;
    }

    const evidence = match[2];
    const index = match.index + match[1].length;
    if (
      !bestMatch
      || index < bestMatch.index
      || (index === bestMatch.index && evidence.length > bestMatch.evidence.length)
    ) {
      bestMatch = { evidence, index };
    }
  }

  return bestMatch && bestMatch.evidence;
};

const extractSkillsFromText = (text, sourceResume) => {
  if (typeof text !== 'string' || !text.trim()) {
    return [];
  }

  const skills = [];
  for (const skill of SKILL_DICTIONARY) {
    const evidence = findEvidence(text, skill.aliases);
    if (evidence) {
      skills.push({
        name: skill.name,
        category: skill.category,
        evidence,
        sourceResume
      });
    }
  }

  return skills;
};

module.exports = {
  SKILL_CATEGORIES,
  SKILL_DICTIONARY,
  extractSkillsFromText
};
