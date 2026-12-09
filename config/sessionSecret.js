const getSessionSecret = (environment = process.env) => {
  const secret = environment.SESSION_SECRET;

  if (typeof secret !== 'string' || !secret.trim()) {
    throw new Error('SESSION_SECRET must be configured before starting SkillNexa.');
  }

  return secret;
};

module.exports = getSessionSecret;
