const express = require('express');
const { isAuthenticated } = require('../middleware/auth');
const { createResumeUpload } = require('../middleware/resumeUpload');
const { createResumeController } = require('../controllers/resumeController');

const createResumeRouter = (options = {}) => {
  const router = express.Router();
  const upload = createResumeUpload(options.storageDirectory);
  const controller = createResumeController(options);

  router.use(isAuthenticated);
  router.get('/', controller.getResumePage);
  router.post(
    '/upload',
    (req, res, next) => upload.single('resume')(req, res, (error) => (
      error ? controller.handleUploadError(error, req, res, next) : next()
    )),
    controller.uploadResume
  );
  router.post('/:resumeId/extract-skills', controller.extractResumeSkills);
  router.get('/:resumeId/text', controller.getResumeText);
  router.post('/:resumeId/delete', controller.deleteResume);

  return router;
};

module.exports = createResumeRouter;
