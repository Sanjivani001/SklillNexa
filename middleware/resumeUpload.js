const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const {
  MAX_FILE_SIZE,
  PRIVATE_UPLOAD_DIRECTORY
} = require('../services/resumeFiles');

const PDF_MIME_TYPE = 'application/pdf';
const DOCX_MIME_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

const getExtension = (filename) => path.posix
  .extname(String(filename).replace(/\\/g, '/'))
  .toLowerCase();

const createResumeUpload = (storageDirectory = PRIVATE_UPLOAD_DIRECTORY) => {
  fs.mkdirSync(storageDirectory, { recursive: true, mode: 0o700 });

  const storage = multer.diskStorage({
    destination: (req, file, callback) => callback(null, storageDirectory),
    filename: (req, file, callback) => {
      const extension = getExtension(file.originalname);
      callback(null, `${crypto.randomUUID()}${extension}`);
    }
  });

  return multer({
    storage,
    limits: {
      fileSize: MAX_FILE_SIZE,
      files: 1,
      fields: 0,
      parts: 2
    },
    fileFilter: (req, file, callback) => {
      const extension = getExtension(file.originalname);
      const validPdf = extension === '.pdf' && file.mimetype === PDF_MIME_TYPE;
      const validDocx = extension === '.docx' && file.mimetype === DOCX_MIME_TYPE;

      if (!validPdf && !validDocx) {
        const error = new Error('Choose a PDF or DOCX file with a matching file type.');
        error.code = 'UNSUPPORTED_RESUME_TYPE';
        return callback(error);
      }

      return callback(null, true);
    }
  });
};

module.exports = {
  createResumeUpload,
  DOCX_MIME_TYPE,
  PDF_MIME_TYPE
};
