const { validationResult } = require('express-validator');
const User = require('../models/User');

const setSessionUser = (req, res, next, user) => {
  req.session.regenerate((err) => {
    if (err) {
      return next(err);
    }

    req.session.userId = user._id.toString();
    req.session.user = {
      id: user._id.toString(),
      fullName: user.fullName,
      email: user.email,
      role: user.role
    };

    return req.session.save((saveErr) => {
      if (saveErr) {
        return next(saveErr);
      }

      return res.redirect('/dashboard');
    });
  });
};

exports.getRegister = (req, res) => {
  res.render('pages/register', {
    title: 'SkillNexa | Register',
    errors: [],
    formData: {}
  });
};

exports.postRegister = async (req, res, next) => {
  const { fullName, email, password } = req.body;

  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    return res.status(400).render('pages/register', {
      title: 'SkillNexa | Register',
      errors: errors.array(),
      formData: { fullName, email }
    });
  }

  try {
    const existingUser = await User.findOne({ email: email.toLowerCase().trim() });

    if (existingUser) {
      return res.status(409).render('pages/register', {
        title: 'SkillNexa | Register',
        errors: [{ msg: 'An account with this email already exists.' }],
        formData: { fullName, email }
      });
    }

    const newUser = await User.create({
      fullName: fullName.trim(),
      email: email.toLowerCase().trim(),
      password
    });

    return setSessionUser(req, res, next, newUser);
  } catch (error) {
    return next(error);
  }
};

exports.getLogin = (req, res) => {
  res.render('pages/login', {
    title: 'SkillNexa | Login',
    errors: [],
    formData: {},
    successMessage: req.query.reset === 'success' ? 'Your password has been updated. Please log in with the new password.' : ''
  });
};

exports.postLogin = async (req, res, next) => {
  const { email, password } = req.body;

  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    return res.status(400).render('pages/login', {
      title: 'SkillNexa | Login',
      errors: errors.array(),
      formData: { email },
      successMessage: ''
    });
  }

  try {
    const user = await User.findOne({ email: email.toLowerCase().trim() });

    if (!user) {
      return res.status(401).render('pages/login', {
        title: 'SkillNexa | Login',
        errors: [{ msg: 'Invalid email or password.' }],
        formData: { email },
        successMessage: ''
      });
    }

    const isPasswordValid = await user.comparePassword(password);

    if (!isPasswordValid) {
      return res.status(401).render('pages/login', {
        title: 'SkillNexa | Login',
        errors: [{ msg: 'Invalid email or password.' }],
        formData: { email },
        successMessage: ''
      });
    }

    return setSessionUser(req, res, next, user);
  } catch (error) {
    return next(error);
  }
};

exports.logout = (req, res, next) => {
  req.session.destroy((err) => {
    if (err) {
      return next(err);
    }

    res.clearCookie(process.env.SESSION_NAME || 'skillnexa.sid');
    return res.redirect('/');
  });
};
