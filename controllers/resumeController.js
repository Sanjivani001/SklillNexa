const path = require('path');
const crypto = require('crypto');
const mongoose = require('mongoose');
const multer = require('multer');
const Resume = require('../models/Resume');
const { extractSkillsFromText } = require('../services/skillExtraction');
const {
  PRIVATE_UPLOAD_DIRECTORY,
  extractResumeText,
  removeResumeFile,
  resolveStoredFile,
  validateResumeSignature
} = require('../services/resumeFiles');

const DOCX_MIME_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

const isValidResumeId = (id) => (
  typeof id === 'string'
  && /^[0-9a-f]{24}$/i.test(id)
  && mongoose.Types.ObjectId.isValid(id)
);

const withSession = (query, session) => (
  session && query && typeof query.session === 'function'
    ? query.session(session)
    : query
);

const safeOriginalFilename = (filename) => {
  const basename = path.posix.basename(String(filename).replace(/\\/g, '/'));
  const cleanName = basename.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 255);
  return cleanName || 'resume';
};

const createResumeController = ({
  ResumeModel = Resume,
  storageDirectory = PRIVATE_UPLOAD_DIRECTORY,
  extractText = extractResumeText,
  extractSkills = extractSkillsFromText,
  validateSignature = validateResumeSignature,
  removeFile = removeResumeFile
} = {}) => {
  const renderPage = (req, res, options = {}, view = 'pages/resume') => {
    res.set('Cache-Control', 'private, no-store');
    return res.status(options.statusCode || 200).render(
      view,
      {
        title: 'SkillNexa | Resume',
        resumes: options.resumes || [],
        errorMessage: options.errorMessage || '',
        successMessage: options.successMessage || ''
      }
    );
  };

  const loadResumes = async (userId) => ResumeModel.find({ user: userId });

  const handleUploadError = async (error, req, res, next) => {
    if (req.file && req.file.filename) {
      try {
        await removeFile(req.file.filename, storageDirectory);
      } catch {
        console.error('Temporary resume cleanup failed.');
      }
    }

    if (error.code === 'LIMIT_FILE_SIZE') {
      return renderPage(req, res, {
        statusCode: 413,
        errorMessage: 'The file exceeds the 5 MB upload limit.'
      });
    }

    if (error.code === 'UNSUPPORTED_RESUME_TYPE' || error instanceof multer.MulterError) {
      return renderPage(req, res, {
        statusCode: 400,
        errorMessage: error.code === 'UNSUPPORTED_RESUME_TYPE'
          ? error.message
          : 'Choose one PDF or DOCX file to upload.'
      });
    }

    return next(new Error('Unable to receive the resume upload. Please try again.'));
  };

  const uploadResume = async (req, res, next) => {
    if (!req.file) {
      return renderPage(req, res, {
        statusCode: 400,
        errorMessage: 'Select a PDF or DOCX file before uploading.'
      });
    }

    const fileType = req.file.mimetype;
    let extractedText;

    try {
      await validateSignature(req.file.path, fileType);
      extractedText = await extractText(req.file.path, fileType);
    } catch {
      try {
        await removeFile(req.file.filename, storageDirectory);
      } catch {
        console.error('Rejected resume cleanup failed.');
      }

      return renderPage(req, res, {
        statusCode: 400,
        errorMessage: 'This file is invalid, unreadable, or contains no supported document structure.'
      });
    }

    try {
      await ResumeModel.create({
        user: req.session.userId,
        originalFilename: safeOriginalFilename(req.file.originalname),
        storedFilename: req.file.filename,
        fileType,
        fileSize: req.file.size,
        processingStatus: 'completed',
        extractionStatus: extractedText ? 'extracted' : 'empty',
        extractedText
      });
    } catch {
      try {
        await removeFile(req.file.filename, storageDirectory);
      } catch {
        console.error('Unrecorded resume cleanup failed.');
      }

      return next(new Error('Unable to save the resume record. Please try again.'));
    }

    return res.redirect('/resume?uploaded=1');
  };

  const getResumePage = async (req, res, next) => {
    try {
      const resumes = await loadResumes(req.session.userId);
      return renderPage(req, res, {
        resumes,
        successMessage: req.query.uploaded === '1'
          ? 'Your resume was uploaded and processed.'
          : req.query.deleted === '1'
            ? 'Your resume and its extracted text were deleted.'
              : req.query.extract === 'completed'
                ? 'Skill extraction is complete. The detected keywords have not been added to your profile.'
                : req.query.extract === 'empty'
                  ? 'There is no extracted resume text to analyze.'
                  : req.query.extract === 'failed'
                    ? 'Skill extraction could not be completed. Please try again.'
                    : req.query.extract === 'unavailable'
                      ? 'Skills can only be extracted after resume text extraction is complete.'
                      : req.query.extract === 'processing'
                        ? 'Skill extraction is already in progress or could not be started.'
                        : ''
      });
    } catch {
      return next(new Error('Unable to load your resumes right now. Please try again.'));
    }
  };

  const getResumeText = async (req, res, next) => {
    if (!isValidResumeId(req.params.resumeId)) {
      return res.status(404).render('errors/404', {
        title: 'SkillNexa | Not Found',
        statusCode: 404,
        message: 'The requested resume was not found.'
      });
    }

    try {
      const resumeQuery = ResumeModel.findOne({
        _id: req.params.resumeId,
        user: req.session.userId
      });
      const resume = await (
        typeof resumeQuery.select === 'function'
          ? resumeQuery.select('+extractedText')
          : resumeQuery
      );

      if (!resume) {
        return res.status(404).render('errors/404', {
          title: 'SkillNexa | Not Found',
          statusCode: 404,
          message: 'The requested resume was not found.'
        });
      }

      res.set({
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff'
      });
      res.type('text/plain; charset=utf-8');
      return res.send(resume.extractedText || '');
    } catch {
      return next(new Error('Unable to load the extracted resume text. Please try again.'));
    }
  };

  const extractResumeSkills = async (req, res, next) => {
    if (!isValidResumeId(req.params.resumeId)) {
      return res.status(404).render('errors/404', {
        title: 'SkillNexa | Not Found',
        statusCode: 404,
        message: 'The requested resume was not found.'
      });
    }

    const resumeFilter = {
      _id: req.params.resumeId,
      user: req.session.userId
    };

    try {
      const resumeQuery = ResumeModel.findOne(resumeFilter);
      const resume = await (
        typeof resumeQuery.select === 'function'
          ? resumeQuery.select('+extractedText +skillExtraction.sourceTextHash')
          : resumeQuery
      );

      if (!resume) {
        return res.status(404).render('errors/404', {
          title: 'SkillNexa | Not Found',
          statusCode: 404,
          message: 'The requested resume was not found.'
        });
      }

      const text = typeof resume.extractedText === 'string' ? resume.extractedText : '';
      const sourceTextHash = crypto.createHash('sha256').update(text).digest('hex');
      const currentExtraction = resume.skillExtraction || {};

      if (resume.extractionStatus !== 'extracted' && resume.extractionStatus !== 'empty') {
        return res.redirect('/resume?extract=unavailable');
      }

      if (currentExtraction.status === 'processing' && currentExtraction.sourceTextHash === sourceTextHash) {
        return res.redirect('/resume?extract=processing');
      }

      if (
        currentExtraction.status === 'completed'
        && currentExtraction.sourceTextHash === sourceTextHash
      ) {
        return res.redirect('/resume?extract=completed');
      }

      if (
        currentExtraction.status === 'empty'
        && currentExtraction.sourceTextHash === sourceTextHash
      ) {
        return res.redirect('/resume?extract=empty');
      }

      if (!text.trim()) {
        const emptyResume = await ResumeModel.findOneAndUpdate(
          resumeFilter,
          {
            $set: {
              'skillExtraction.status': 'empty',
              'skillExtraction.extractedSkills': [],
              'skillExtraction.extractionDate': new Date(),
              'skillExtraction.sourceTextHash': sourceTextHash,
              'skillExtraction.errorMessage': 'No extracted resume text is available to analyze.'
            }
          },
          { new: true }
        );
        if (!emptyResume) {
          return res.status(404).render('errors/404', {
            title: 'SkillNexa | Not Found',
            statusCode: 404,
            message: 'The requested resume was not found.'
          });
        }
        return res.redirect('/resume?extract=empty');
      }

      const claimedResume = await ResumeModel.findOneAndUpdate(
        {
          ...resumeFilter,
          extractionStatus: 'extracted',
          'skillExtraction.status': { $ne: 'processing' }
        },
        {
          $set: {
            'skillExtraction.status': 'processing',
            'skillExtraction.extractedSkills': [],
            'skillExtraction.extractionDate': null,
            'skillExtraction.sourceTextHash': sourceTextHash,
            'skillExtraction.errorMessage': ''
          }
        },
        { new: true }
      );

      if (!claimedResume) {
        return res.redirect('/resume?extract=processing');
      }

      try {
        const extractedSkills = extractSkills(text, resume._id);
        const savedResume = await ResumeModel.findOneAndUpdate(
          {
            ...resumeFilter,
            'skillExtraction.status': 'processing',
            'skillExtraction.sourceTextHash': sourceTextHash
          },
          {
            $set: {
              'skillExtraction.status': 'completed',
              'skillExtraction.extractedSkills': extractedSkills,
              'skillExtraction.extractionDate': new Date(),
              'skillExtraction.errorMessage': ''
            }
          },
          { new: true }
        );

        if (!savedResume) {
          return next(new Error('Unable to save the extracted skills. Please try again.'));
        }
      } catch {
        try {
          await ResumeModel.findOneAndUpdate(
            {
              ...resumeFilter,
              'skillExtraction.status': 'processing',
              'skillExtraction.sourceTextHash': sourceTextHash
            },
            {
              $set: {
                'skillExtraction.status': 'failed',
                'skillExtraction.extractedSkills': [],
                'skillExtraction.extractionDate': new Date(),
                'skillExtraction.errorMessage': 'Skill extraction could not be completed. Please try again.'
              }
            },
            { new: true }
          );
        } catch {
          return next(new Error('Unable to update the skill extraction status. Please try again.'));
        }

        return res.redirect('/resume?extract=failed');
      }

      return res.redirect('/resume?extract=completed');
    } catch {
      return next(new Error('Unable to process skills for this resume. Please try again.'));
    }
  };

  const deleteResume = async (req, res, next) => {
    if (!isValidResumeId(req.params.resumeId)) {
      return res.status(404).render('errors/404', {
        title: 'SkillNexa | Not Found',
        statusCode: 404,
        message: 'The requested resume was not found.'
      });
    }

    try {
      const resume = await ResumeModel.findOne({
        _id: req.params.resumeId,
        user: req.session.userId
      });

      if (!resume) {
        return res.status(404).render('errors/404', {
          title: 'SkillNexa | Not Found',
          statusCode: 404,
          message: 'The requested resume was not found.'
        });
      }

      resolveStoredFile(resume.storedFilename, storageDirectory);
      await removeFile(resume.storedFilename, storageDirectory);
      const result = await ResumeModel.deleteOne({
        _id: resume._id,
        user: req.session.userId
      });
      if (result.deletedCount !== 1) {
        return next(new Error('Unable to delete the resume safely. Please try again.'));
      }

      return res.redirect('/resume?deleted=1');
    } catch {
      return next(new Error('Unable to delete the resume safely. Please try again.'));
    }
  };

  return {
    deleteResume,
    extractResumeSkills,
    getResumePage,
    getResumeText,
    handleUploadError,
    uploadResume
  };
};

module.exports = {
  createResumeController,
  safeOriginalFilename
};
