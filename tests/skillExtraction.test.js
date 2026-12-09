const assert = require('node:assert/strict');
const test = require('node:test');
const {
  SKILL_CATEGORIES,
  extractSkillsFromText
} = require('../services/skillExtraction');

const skillsByName = (text) => extractSkillsFromText(text, 'resume-reference');

test('detects common technical and professional skills with their categories', () => {
  const skills = skillsByName(
    'Built a React application with JavaScript, Node.js, PostgreSQL, Docker, and teamwork.'
  );
  const detected = new Map(skills.map((skill) => [skill.name, skill]));

  assert.deepEqual([...detected.keys()], [
    'JavaScript',
    'Node.js',
    'PostgreSQL',
    'React',
    'Docker',
    'Teamwork'
  ]);
  assert.equal(detected.get('JavaScript').category, 'Programming Languages');
  assert.equal(detected.get('React').category, 'Frameworks and Libraries');
  assert.equal(detected.get('PostgreSQL').category, 'Databases');
  assert.equal(detected.get('Teamwork').category, 'Professional and Soft Skills');
  assert.equal(detected.get('React').evidence, 'React');
  assert.equal(detected.get('React').sourceResume, 'resume-reference');
});

test('normalizes aliases and deduplicates equivalent mentions', () => {
  const skills = skillsByName(
    'JS, JavaScript, Node, Node.js, ReactJS, React, Mongo, MongoDB, Postgre, PostgreSQL.'
  );

  assert.deepEqual(skills.map((skill) => skill.name), [
    'JavaScript',
    'Node.js',
    'MongoDB',
    'PostgreSQL',
    'React'
  ]);
  assert.equal(skills.find((skill) => skill.name === 'React').evidence, 'ReactJS');
});

test('matches case-insensitively and preserves the exact matched text', () => {
  const skills = skillsByName('jAvAsCrIpT, mOnGo, and REACTjs');
  const detected = new Map(skills.map((skill) => [skill.name, skill]));

  assert.deepEqual([...detected.keys()], ['JavaScript', 'MongoDB', 'React']);
  assert.equal(detected.get('JavaScript').evidence, 'jAvAsCrIpT');
  assert.equal(detected.get('MongoDB').evidence, 'mOnGo');
});

test('does not match partial words or overlapping technical terms', () => {
  const skills = skillsByName(
    'JavaScript developer, JavaScripted workflows, ReactNative, MySQL, GitHub, Pythonic code, and résuméJavaScript.'
  );

  assert.deepEqual(skills.map((skill) => skill.name), ['JavaScript', 'MySQL', 'GitHub']);
});

test('returns no matches for empty, unsupported, or irrelevant text', () => {
  assert.deepEqual(skillsByName(''), []);
  assert.deepEqual(skillsByName(' \n\t '), []);
  assert.deepEqual(skillsByName(null), []);
  assert.deepEqual(skillsByName('A motivated student seeking an opportunity to grow.'), []);
  assert.deepEqual(skillsByName('□□□□□□ 12345 !!!'), []);
});

test('uses only declared categories and records no inferred proficiency', () => {
  const skills = skillsByName('Machine Learning with Python and communication skills.');

  assert.ok(skills.every((skill) => SKILL_CATEGORIES.includes(skill.category)));
  assert.ok(skills.every((skill) => !('proficiency' in skill)));
  assert.ok(skills.every((skill) => !('yearsOfExperience' in skill)));
  assert.equal(skills.find((skill) => skill.name === 'Machine Learning').category, 'Data Science and AI/ML');
  assert.equal(skills.find((skill) => skill.name === 'Communication').category, 'Professional and Soft Skills');
});
