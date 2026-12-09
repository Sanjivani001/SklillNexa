const { getQuestionSet } = require('./questionBank');
const { getQuestionCountForScore } = require('./passwordResetService');

const scoreAttempt = (questions, answers) => {
  const answerMap = new Map((answers || []).map((answer) => [String(answer.questionId), Number(answer.selectedOption)]));
  const results = questions.map((question) => {
    const selected = answerMap.get(question.id);
    return {
      questionId: question.id,
      correct: selected === question.answer,
      correctOption: question.answer,
      explanation: question.explanation,
      prompt: question.prompt,
      options: question.options,
      selectedOption: Number.isInteger(selected) ? selected : null
    };
  });
  const score = results.filter((result) => result.correct).length;
  const percentage = results.length ? Math.round((score / results.length) * 100) : 0;
  const proficiencyLevel = percentage >= 85 ? 'advanced' : percentage >= 60 ? 'intermediate' : 'beginner';
  return { score, total: results.length, percentage, proficiencyLevel, results };
};

const QUESTION_COUNTS = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100];

const recommendedQuestionCount = (latestAttempt) => {
  if (!latestAttempt || latestAttempt.status !== 'submitted') return 10;
  return getQuestionCountForScore(Number(latestAttempt.percentage));
};

const generateQuestions = (skill, difficulty, count = 10, random = Math.random) => (
  getQuestionSet(skill, difficulty, count, random)
);

module.exports = { QUESTION_COUNTS, recommendedQuestionCount, generateQuestions, scoreAttempt };
