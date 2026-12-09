const fs = require('fs');
const path = require('path');
const yauzl = require('yauzl');

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const MAX_ARCHIVE_SIZE = 25 * 1024 * 1024;
const MAX_ARCHIVE_ENTRIES = 1000;
const MAX_EXTRACTED_TEXT_LENGTH = 200000;
const PRIVATE_UPLOAD_DIRECTORY = path.resolve(__dirname, '../private_uploads');

fs.mkdirSync(PRIVATE_UPLOAD_DIRECTORY, { recursive: true, mode: 0o700 });

const resolveStoredFile = (storedFilename, directory = PRIVATE_UPLOAD_DIRECTORY) => {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:pdf|docx)$/.test(storedFilename)) {
    throw new Error('Invalid stored resume filename.');
  }

  return path.join(directory, storedFilename);
};

const validateDocxArchive = (filePath) => new Promise((resolve, reject) => {
  yauzl.open(filePath, {
    lazyEntries: true,
    validateEntrySizes: true,
    autoClose: false
  }, (openError, archive) => {
    if (openError || !archive) {
      return reject(new Error('The DOCX file is not a valid document.'));
    }

    let finished = false;
    let entryCount = 0;
    let uncompressedSize = 0;
    const requiredEntries = new Set();
    const finish = (error) => {
      if (finished) {
        return;
      }

      finished = true;
      archive.close();

      if (error) {
        reject(error);
      } else if (!requiredEntries.has('[Content_Types].xml')
        || !requiredEntries.has('word/document.xml')) {
        reject(new Error('The DOCX file is missing required document parts.'));
      } else {
        resolve();
      }
    };

    archive.on('error', () => finish(new Error('The DOCX file is not a valid document.')));
    archive.on('end', () => finish());
    archive.on('entry', (entry) => {
      entryCount += 1;
      uncompressedSize += entry.uncompressedSize;

      if (entryCount > MAX_ARCHIVE_ENTRIES || uncompressedSize > MAX_ARCHIVE_SIZE
        || entry.generalPurposeBitFlag & 1
        || entry.fileName.startsWith('/')
        || entry.fileName.includes('\\')
        || entry.fileName.split('/').includes('..')) {
        return finish(new Error('The DOCX file is not a valid document.'));
      }

      if (entry.fileName === '[Content_Types].xml' || entry.fileName === 'word/document.xml') {
        requiredEntries.add(entry.fileName);
      }

      if (entry.fileName.endsWith('/')) {
        archive.readEntry();
        return;
      }

      archive.openReadStream(entry, (streamError, stream) => {
        if (streamError || !stream) {
          return finish(new Error('The DOCX file is not a valid document.'));
        }

        stream.on('error', () => finish(new Error('The DOCX file is not a valid document.')));
        stream.on('end', () => archive.readEntry());
        stream.resume();
      });
    });

    archive.readEntry();
  });
});

const validateResumeSignature = async (filePath, fileType) => {
  const fileHandle = await fs.promises.open(filePath, 'r');
  const header = Buffer.alloc(1024);

  try {
    const { bytesRead } = await fileHandle.read(header, 0, header.length, 0);

    if (fileType === 'application/pdf') {
      if (header.subarray(0, bytesRead).indexOf(Buffer.from('%PDF-')) === -1) {
        throw new Error('The uploaded file does not contain a valid PDF signature.');
      }
      return;
    }

    if (fileType !== 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      || bytesRead < 4
      || header[0] !== 0x50
      || header[1] !== 0x4b
      || header[2] !== 0x03
      || header[3] !== 0x04) {
      throw new Error('The uploaded file does not contain a valid DOCX signature.');
    }

    await validateDocxArchive(filePath);
  } finally {
    await fileHandle.close();
  }
};

const extractPdfText = async (filePath) => {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const data = new Uint8Array(await fs.promises.readFile(filePath));
  const document = await getDocument({
    data,
    isEvalSupported: false,
    useSystemFonts: true,
    verbosity: 0
  }).promise;

  try {
    if (document.numPages < 1 || document.numPages > 100) {
      throw new Error('The PDF contains too many pages to process.');
    }

    const pages = [];

    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber);
      const content = await page.getTextContent();
      pages.push(content.items.map((item) => item.str || '').join(' '));
      page.cleanup();
    }

    return pages.join('\n').trim();
  } finally {
    await document.destroy();
  }
};

const extractResumeText = async (filePath, fileType) => {
  let text;

  if (fileType === 'application/pdf') {
    text = await extractPdfText(filePath);
  } else if (fileType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
    const mammoth = require('mammoth');
    const result = await mammoth.extractRawText({ path: filePath });
    text = result.value.trim();
  } else {
    throw new Error('Unsupported resume file type.');
  }

  if (text.length > MAX_EXTRACTED_TEXT_LENGTH) {
    throw new Error('The document contains too much text to process.');
  }

  return text;
};

const removeResumeFile = async (storedFilename, directory = PRIVATE_UPLOAD_DIRECTORY) => {
  const filePath = resolveStoredFile(storedFilename, directory);

  try {
    await fs.promises.unlink(filePath);
  } catch (error) {
    if (error.code !== 'ENOENT') {
      throw error;
    }
  }
};

module.exports = {
  MAX_FILE_SIZE,
  MAX_EXTRACTED_TEXT_LENGTH,
  PRIVATE_UPLOAD_DIRECTORY,
  extractResumeText,
  removeResumeFile,
  resolveStoredFile,
  validateResumeSignature
};
