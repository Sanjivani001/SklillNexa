const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { once } = require('node:events');
const test = require('node:test');
const express = require('express');
const mongoose = require('mongoose');
const JSZip = require('jszip');
const Resume = require('../models/Resume');
const createResumeRouter = require('../routes/resumeRoutes');
const { createResumeController } = require('../controllers/resumeController');
const { extractSkillsFromText } = require('../services/skillExtraction');
const {
  DOCX_MIME_TYPE,
  PDF_MIME_TYPE
} = require('../middleware/resumeUpload');
const {
  extractResumeText,
  removeResumeFile,
  validateResumeSignature
} = require('../services/resumeFiles');

const makePdf = (text = 'Resume PDF test text') => {
  const stream = `BT /F1 18 Tf 72 720 Td (${text}) Tj ET`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`
  ];
  let content = '%PDF-1.4\n%ResumeTest\n';
  const offsets = [0];

  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(content, 'binary'));
    content += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });

  const xrefOffset = Buffer.byteLength(content, 'binary');
  content += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach((offset) => {
    content += `${String(offset).padStart(10, '0')} 00000 n \n`;
  });
  content += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return Buffer.from(content, 'binary');
};

const makeDocx = async (text = 'Resume DOCX test text') => {
  const zip = new JSZip();
  zip.file('[Content_Types].xml', '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  zip.file('_rels/.rels', '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  zip.file('word/document.xml', `<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>${text}</w:t></w:r></w:p></w:body></w:document>`);
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
};

const createFakeResumeModel = () => {
  const records = new Map();
  const getPath = (record, pathName) => pathName.split('.').reduce(
    (value, key) => (value === undefined || value === null ? undefined : value[key]),
    record
  );
  const matches = (record, filter) => Object.entries(filter).every(([key, expected]) => {
    const actual = getPath(record, key);
    if (expected && typeof expected === 'object' && '$ne' in expected) {
      return String(actual) !== String(expected.$ne);
    }
    return String(actual) === String(expected);
  });
  const setPath = (record, pathName, value) => {
    const keys = pathName.split('.');
    const lastKey = keys.pop();
    const parent = keys.reduce((current, key) => {
      if (!current[key]) {
        current[key] = {};
      }
      return current[key];
    }, record);
    if (pathName === 'skillExtraction.extractedSkills') {
      parent[lastKey] = value.map((skill) => ({
        ...skill,
        _id: skill._id || new mongoose.Types.ObjectId(),
        approvedAt: skill.approvedAt || null,
        rejectedAt: skill.rejectedAt || null
      }));
      Object.defineProperty(parent[lastKey], 'id', {
        value: (id) => parent[lastKey].find((skill) => String(skill._id) === String(id))
      });
      return;
    }
    parent[lastKey] = value;
  };

  const ResumeModel = {
    records,
    failSave: false,
    async create(data) {
      const resume = {
        ...data,
        _id: new mongoose.Types.ObjectId(),
        uploadedAt: new Date(),
        skillExtraction: {
          status: 'pending',
          extractedSkills: [],
          extractionDate: null,
          sourceTextHash: '',
          errorMessage: ''
        },
        async save() {
          if (ResumeModel.failSave) {
            throw new Error('injected resume save failure');
          }
          return this;
        }
      };
      records.set(resume._id.toString(), resume);
      return resume;
    },
    async find(filter) {
      return [...records.values()].filter((resume) => (
        String(resume.user) === String(filter.user)
      ));
    },
    async findOne(filter) {
      const resume = records.get(String(filter._id));
      return resume && String(resume.user) === String(filter.user) ? resume : null;
    },
    async findOneAndUpdate(filter, update) {
      const resume = [...records.values()].find((record) => matches(record, filter));
      if (!resume) {
        return null;
      }
      Object.entries(update.$set).forEach(([key, value]) => setPath(resume, key, value));
      return resume;
    },
    async deleteOne(filter) {
      const resume = records.get(String(filter._id));
      if (!resume || String(resume.user) !== String(filter.user)) {
        return { deletedCount: 0 };
      }

      records.delete(String(filter._id));
      return { deletedCount: 1 };
    }
  };
  return ResumeModel;
};

const createFakeProfileModel = () => {
  const records = new Map();
  class FakeProfile {
    constructor(data = {}) {
      this.user = data.user;
      this.fullName = data.fullName || '';
      this.skills = data.skills || [];
      this.isNew = true;
    }

    async save() {
      if (FakeProfile.failSave) {
        throw new Error('injected profile save failure');
      }
      this.isNew = false;
      records.set(String(this.user), this);
      return this;
    }

    static async findOne(filter) {
      return records.get(String(filter.user)) || null;
    }
  }
  FakeProfile.records = records;
  FakeProfile.failSave = false;
  return FakeProfile;
};

const createFakeTransaction = (ResumeModel, ProfileModel) => async (operation) => {
  const resumeSnapshot = [...ResumeModel.records.entries()].map(([key, resume]) => {
    const restoredSkills = resume.skillExtraction.extractedSkills.map((skill) => ({ ...skill }));
    Object.defineProperty(restoredSkills, 'id', {
      value: (id) => restoredSkills.find((skill) => String(skill._id) === String(id))
    });
    return [key, {
      ...resume,
      skillExtraction: {
        ...resume.skillExtraction,
        extractedSkills: restoredSkills
      }
    }];
  });
  const profileSnapshot = [...ProfileModel.records.entries()].map(([key, profile]) => [
    key,
    Object.assign(Object.create(Object.getPrototypeOf(profile)), profile, {
      skills: profile.skills.map((skill) => ({ ...skill }))
    })
  ]);

  try {
    return await operation({});
  } catch (error) {
    ResumeModel.records.clear();
    resumeSnapshot.forEach(([key, resume]) => ResumeModel.records.set(key, resume));
    ProfileModel.records.clear();
    profileSnapshot.forEach(([key, profile]) => ProfileModel.records.set(key, profile));
    throw error;
  }
};

const startTestApp = async ({
  storageDirectory,
  ResumeModel,
  ProfileModel,
  controllerOptions = {}
}) => {
  const app = express();
  app.set('view engine', 'ejs');
  app.set('views', path.resolve(__dirname, '../views'));
  app.use(express.urlencoded({ extended: true }));
  app.use((req, res, next) => {
    const userId = req.get('x-test-user');
    req.session = userId ? {
      userId,
      user: { fullName: req.get('x-test-name') || 'Test Student' }
    } : {};
    res.locals.isAuthenticated = !!userId;
    res.locals.currentUser = null;
    next();
  });
  app.use('/resume', createResumeRouter({
    storageDirectory,
    ResumeModel,
    ProfileModel,
    ...controllerOptions
  }));
  const reviewController = createResumeController({ storageDirectory, ResumeModel, ProfileModel, ...controllerOptions });
  app.use((error, req, res, next) => {
    res.status(error.status || 500).render('errors/404', {
      title: 'SkillNexa | Error',
      statusCode: error.status || 500,
      message: error.message
    });
  });

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');

  const request = (userId, route, options = {}) => fetch(
    `http://127.0.0.1:${server.address().port}${route}`,
    {
      ...options,
      headers: {
        ...(userId ? { 'x-test-user': userId } : {}),
        ...options.headers
      },
      redirect: 'manual'
    }
  );

  return {
    request,
    ResumeModel,
    close: async () => {
      server.close();
      await once(server, 'close');
    }
  };
};

const createUploadForm = (buffer, filename, mimeType) => {
  const form = new FormData();
  form.append('resume', new Blob([buffer], { type: mimeType }), filename);
  return form;
};

const uploadAndExtractResume = async (app, userId, text) => {
  const upload = await app.request(userId, '/resume/upload', {
    method: 'POST',
    body: createUploadForm(makePdf(text), 'resume.pdf', PDF_MIME_TYPE)
  });
  assert.equal(upload.status, 302);
  const resume = [...app.ResumeModel.records.values()].at(-1);
  const extraction = await app.request(userId, `/resume/${resume._id}/extract-skills`, {
    method: 'POST'
  });
  assert.equal(extraction.headers.get('location'), '/resume?extract=completed');
  return resume;
};

const withTemporaryDirectory = async (run) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'skillnexa-resume-test-'));

  try {
    await run(directory);
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
};

test('Resume metadata schema requires an owner and server-generated filename', async () => {
  assert.equal(Resume.schema.path('extractedText').options.select, false);

  const valid = new Resume({
    user: new mongoose.Types.ObjectId(),
    originalFilename: 'student-resume.pdf',
    storedFilename: `${crypto.randomUUID()}.pdf`,
    fileType: PDF_MIME_TYPE,
    fileSize: 1024
  });
  await assert.doesNotReject(valid.validate());

  const invalid = new Resume({
    originalFilename: '../resume.pdf',
    storedFilename: '../resume.pdf',
    fileType: 'text/plain',
    fileSize: 6 * 1024 * 1024
  });
  await assert.rejects(invalid.validate(), { name: 'ValidationError' });
});

test('unauthenticated users cannot access or upload resumes', async () => {
  await withTemporaryDirectory(async (storageDirectory) => {
    const app = await startTestApp({
      storageDirectory,
      ResumeModel: createFakeResumeModel()
    });

    try {
      const page = await app.request(null, '/resume');
      const upload = await app.request(null, '/resume/upload', {
        method: 'POST',
        body: createUploadForm(makePdf(), 'resume.pdf', PDF_MIME_TYPE)
      });

      assert.equal(page.status, 302);
      assert.equal(page.headers.get('location'), '/login');
      assert.equal(upload.status, 302);
      assert.equal(upload.headers.get('location'), '/login');
      assert.deepEqual(await fs.readdir(storageDirectory), []);
    } finally {
      await app.close();
    }
  });
});

test('valid PDF and DOCX uploads extract text and store owner-scoped metadata', async () => {
  await withTemporaryDirectory(async (storageDirectory) => {
    const ResumeModel = createFakeResumeModel();
    const app = await startTestApp({ storageDirectory, ResumeModel });
    const userId = new mongoose.Types.ObjectId().toString();

    try {
      const pdfResponse = await app.request(userId, '/resume/upload', {
        method: 'POST',
        body: createUploadForm(makePdf(), 'C:\\private\\student.pdf', PDF_MIME_TYPE)
      });
      assert.equal(pdfResponse.status, 302);
      const docxResponse = await app.request(userId, '/resume/upload', {
        method: 'POST',
        body: createUploadForm(await makeDocx(), 'student.docx', DOCX_MIME_TYPE)
      });
      assert.equal(docxResponse.status, 302);

      const records = [...ResumeModel.records.values()];
      assert.equal(records.length, 2);
      assert.ok(records.every((resume) => resume.user === userId));
      assert.ok(records.every((resume) => resume.processingStatus === 'completed'));
      assert.ok(records.every((resume) => resume.extractionStatus === 'extracted'));
      assert.ok(records.some((resume) => resume.originalFilename === 'student.pdf'));
      assert.ok(records.every((resume) => !resume.storedFilename.includes('student')));
      assert.match(records.find((resume) => resume.fileType === PDF_MIME_TYPE).extractedText, /Resume PDF test text/);
      assert.match(records.find((resume) => resume.fileType === DOCX_MIME_TYPE).extractedText, /Resume DOCX test text/);
      assert.ok((await fs.readdir(storageDirectory)).length === 2);

      const page = await app.request(userId, '/resume');
      const html = await page.text();
      assert.equal(page.status, 200);
      assert.match(html, /Supported formats: PDF and DOCX/);
      assert.match(html, /5 MB/);
      assert.doesNotMatch(html, new RegExp(storageDirectory.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    } finally {
      await app.close();
    }
  });
});

test('unsupported MIME types and oversized files are rejected and cleaned up', async () => {
  await withTemporaryDirectory(async (storageDirectory) => {
    const ResumeModel = createFakeResumeModel();
    const app = await startTestApp({ storageDirectory, ResumeModel });
    const userId = new mongoose.Types.ObjectId().toString();

    try {
      const unsupported = await app.request(userId, '/resume/upload', {
        method: 'POST',
        body: createUploadForm(makePdf(), 'resume.pdf', 'text/plain')
      });
      assert.equal(unsupported.status, 400);
      assert.match(await unsupported.text(), /Choose a PDF or DOCX file/);

      const oversized = await app.request(userId, '/resume/upload', {
        method: 'POST',
        body: createUploadForm(Buffer.alloc(5 * 1024 * 1024 + 1, 0x41), 'large.pdf', PDF_MIME_TYPE)
      });
      assert.equal(oversized.status, 413);
      assert.match(await oversized.text(), /5 MB upload limit/);
      assert.equal(ResumeModel.records.size, 0);
      assert.deepEqual(await fs.readdir(storageDirectory), []);
    } finally {
      await app.close();
    }
  });
});

test('unsupported extensions and invalid file signatures are rejected', async () => {
  await withTemporaryDirectory(async (storageDirectory) => {
    const ResumeModel = createFakeResumeModel();
    const app = await startTestApp({ storageDirectory, ResumeModel });
    const userId = new mongoose.Types.ObjectId().toString();

    try {
      const unsupported = await app.request(userId, '/resume/upload', {
        method: 'POST',
        body: createUploadForm(makePdf(), 'resume.txt', PDF_MIME_TYPE)
      });
      assert.equal(unsupported.status, 400);

      const missing = await app.request(userId, '/resume/upload', { method: 'POST' });
      assert.equal(missing.status, 400);
      assert.match(await missing.text(), /Select a PDF or DOCX file/);

      const invalidPdf = await app.request(userId, '/resume/upload', {
        method: 'POST',
        body: createUploadForm(Buffer.from('not a PDF'), 'fake.pdf', PDF_MIME_TYPE)
      });
      assert.equal(invalidPdf.status, 400);
      assert.match(await invalidPdf.text(), /invalid, unreadable/);

      const invalidDocx = await app.request(userId, '/resume/upload', {
        method: 'POST',
        body: createUploadForm(Buffer.concat([
          Buffer.from([0x50, 0x4b, 0x03, 0x04]),
          Buffer.from('not a zip')
        ]), 'fake.docx', DOCX_MIME_TYPE)
      });
      assert.equal(invalidDocx.status, 400);
      assert.equal(ResumeModel.records.size, 0);
      assert.deepEqual(await fs.readdir(storageDirectory), []);
    } finally {
      await app.close();
    }
  });
});

test('resume text and deletion are isolated to the authenticated owner', async () => {
  await withTemporaryDirectory(async (storageDirectory) => {
    const ResumeModel = createFakeResumeModel();
    const app = await startTestApp({ storageDirectory, ResumeModel });
    const ownerId = new mongoose.Types.ObjectId().toString();
    const otherId = new mongoose.Types.ObjectId().toString();

    try {
      const upload = await app.request(ownerId, '/resume/upload', {
        method: 'POST',
        body: createUploadForm(makePdf('Owner only resume text'), 'resume.pdf', PDF_MIME_TYPE)
      });
      assert.equal(upload.status, 302);
      const resume = [...ResumeModel.records.values()][0];
      const textPath = `/resume/${resume._id}/text`;
      const deletePath = `/resume/${resume._id}/delete`;

      const foreignText = await app.request(otherId, textPath);
      const foreignDelete = await app.request(otherId, deletePath, { method: 'POST' });
      assert.equal(foreignText.status, 404);
      assert.equal(foreignDelete.status, 404);
      assert.equal(ResumeModel.records.size, 1);
      assert.match(await foreignText.text(), /requested resume was not found/i);

      const ownText = await app.request(ownerId, textPath);
      assert.equal(ownText.status, 200);
      assert.equal(ownText.headers.get('content-type'), 'text/plain; charset=utf-8');
      assert.equal(ownText.headers.get('cache-control'), 'private, no-store');
      assert.match(await ownText.text(), /Owner only resume text/);

      const storedPath = path.join(storageDirectory, resume.storedFilename);
      const ownDelete = await app.request(ownerId, deletePath, { method: 'POST' });
      assert.equal(ownDelete.status, 302);
      assert.equal(ResumeModel.records.size, 0);
      await assert.rejects(fs.access(storedPath), { code: 'ENOENT' });
    } finally {
      await app.close();
    }
  });
});

test('skill extraction is authenticated, owner-scoped, deduplicated, and stored separately', async () => {
  await withTemporaryDirectory(async (storageDirectory) => {
    const ResumeModel = createFakeResumeModel();
    let extractionCalls = 0;
    const app = await startTestApp({
      storageDirectory,
      ResumeModel,
      controllerOptions: {
        extractSkills: (text, resumeId) => {
          extractionCalls += 1;
          return extractSkillsFromText(text, resumeId);
        }
      }
    });
    const ownerId = new mongoose.Types.ObjectId().toString();
    const otherId = new mongoose.Types.ObjectId().toString();

    try {
      const unauthenticated = await app.request(null, `/resume/${new mongoose.Types.ObjectId()}/extract-skills`, {
        method: 'POST'
      });
      assert.equal(unauthenticated.status, 302);
      assert.equal(unauthenticated.headers.get('location'), '/login');

      const upload = await app.request(ownerId, '/resume/upload', {
        method: 'POST',
        body: createUploadForm(
          makePdf('ReactJS and JS with Mongo and Postgre.'),
          'resume.pdf',
          PDF_MIME_TYPE
        )
      });
      assert.equal(upload.status, 302);
      const resume = [...ResumeModel.records.values()][0];
      const extractionPath = `/resume/${resume._id}/extract-skills`;

      const foreign = await app.request(otherId, extractionPath, {
        method: 'POST',
        body: new URLSearchParams({ userId: ownerId })
      });
      assert.equal(foreign.status, 404);
      assert.equal(extractionCalls, 0);
      assert.equal(resume.skillExtraction.status, 'pending');

      const result = await app.request(ownerId, extractionPath, { method: 'POST' });
      assert.equal(result.status, 302);
      assert.equal(result.headers.get('location'), '/resume?extract=completed');
      assert.equal(resume.user, ownerId);
      assert.equal(resume.skillExtraction.status, 'completed');
      assert.ok(resume.skillExtraction.extractionDate instanceof Date);
      assert.deepEqual(
        resume.skillExtraction.extractedSkills.map((skill) => skill.name),
        ['JavaScript', 'MongoDB', 'PostgreSQL', 'React']
      );
      assert.ok(resume.skillExtraction.extractedSkills.every(
        (skill) => String(skill.sourceResume) === String(resume._id)
      ));

      const extractionDate = resume.skillExtraction.extractionDate;
      const repeated = await app.request(ownerId, extractionPath, { method: 'POST' });
      assert.equal(repeated.headers.get('location'), '/resume?extract=completed');
      assert.equal(extractionCalls, 1);
      assert.equal(resume.skillExtraction.extractionDate, extractionDate);

      const page = await app.request(ownerId, '/resume');
      const html = await page.text();
      assert.match(html, /4 detected skills/);
      assert.doesNotMatch(html, /Skill Review/);
      assert.doesNotMatch(html, /Skills stay out of your profile until approved/);
      assert.doesNotMatch(html, /Extract skills/);
    } finally {
      await app.close();
    }
  });
});

test('empty text and extraction failures produce safe, visible status transitions', async () => {
  await withTemporaryDirectory(async (storageDirectory) => {
    const ResumeModel = createFakeResumeModel();
    let shouldFail = true;
    const app = await startTestApp({
      storageDirectory,
      ResumeModel,
      controllerOptions: {
        extractSkills: (text, resumeId) => {
          if (shouldFail) {
            throw new Error(`unexpected resume text: ${text}`);
          }
          return extractSkillsFromText(text, resumeId);
        }
      }
    });
    const userId = new mongoose.Types.ObjectId().toString();

    try {
      const emptyUpload = await app.request(userId, '/resume/upload', {
        method: 'POST',
        body: createUploadForm(makePdf(''), 'empty.pdf', PDF_MIME_TYPE)
      });
      assert.equal(emptyUpload.status, 302);
      const emptyResume = [...ResumeModel.records.values()][0];
      const emptyExtraction = await app.request(userId, `/resume/${emptyResume._id}/extract-skills`, {
        method: 'POST'
      });
      assert.equal(emptyExtraction.headers.get('location'), '/resume?extract=empty');
      assert.equal(emptyResume.skillExtraction.status, 'empty');
      assert.deepEqual(emptyResume.skillExtraction.extractedSkills, []);
      const emptyExtractionDate = emptyResume.skillExtraction.extractionDate;
      const repeatedEmpty = await app.request(userId, `/resume/${emptyResume._id}/extract-skills`, {
        method: 'POST'
      });
      assert.equal(repeatedEmpty.headers.get('location'), '/resume?extract=empty');
      assert.equal(emptyResume.skillExtraction.extractionDate, emptyExtractionDate);

      const upload = await app.request(userId, '/resume/upload', {
        method: 'POST',
        body: createUploadForm(makePdf('React and JavaScript'), 'resume.pdf', PDF_MIME_TYPE)
      });
      assert.equal(upload.status, 302);
      const resume = [...ResumeModel.records.values()].find((record) => record.extractionStatus === 'extracted');
      const extractionPath = `/resume/${resume._id}/extract-skills`;

      const failed = await app.request(userId, extractionPath, { method: 'POST' });
      assert.equal(failed.headers.get('location'), '/resume?extract=failed');
      assert.equal(resume.skillExtraction.status, 'failed');
      assert.match(resume.skillExtraction.errorMessage, /could not be completed/i);
      assert.doesNotMatch(resume.skillExtraction.errorMessage, /unexpected resume text/);

      shouldFail = false;
      const retry = await app.request(userId, extractionPath, { method: 'POST' });
      assert.equal(retry.headers.get('location'), '/resume?extract=completed');
      assert.equal(resume.skillExtraction.status, 'completed');
      assert.deepEqual(
        resume.skillExtraction.extractedSkills.map((skill) => skill.name),
        ['JavaScript', 'React']
      );
    } finally {
      await app.close();
    }
  });
});

test('skill extraction schema validates state, category, evidence, and source resume', async () => {
  const resumeId = new mongoose.Types.ObjectId();
  const valid = new Resume({
    user: new mongoose.Types.ObjectId(),
    originalFilename: 'student-resume.pdf',
    storedFilename: `${crypto.randomUUID()}.pdf`,
    fileType: PDF_MIME_TYPE,
    fileSize: 1024,
    skillExtraction: {
      status: 'completed',
      extractedSkills: [{
        name: 'JavaScript',
        category: 'Programming Languages',
        evidence: 'JS',
        sourceResume: resumeId
      }]
    }
  });
  await assert.doesNotReject(valid.validate());

  valid.skillExtraction.status = 'unknown';
  await assert.rejects(valid.validate(), { name: 'ValidationError' });
});

test.skip('skill review feature removed: individual review actions', async () => {
  await withTemporaryDirectory(async (storageDirectory) => {
    const ResumeModel = createFakeResumeModel();
    const ProfileModel = createFakeProfileModel();
    const runTransaction = createFakeTransaction(ResumeModel, ProfileModel);
    const app = await startTestApp({
      storageDirectory,
      ResumeModel,
      ProfileModel,
      controllerOptions: { runTransaction }
    });
    const ownerId = new mongoose.Types.ObjectId().toString();
    const otherId = new mongoose.Types.ObjectId().toString();

    try {
      const resume = await uploadAndExtractResume(app, ownerId, 'ReactJS JavaScript Python');
      const react = resume.skillExtraction.extractedSkills.find((skill) => skill.name === 'React');
      const javascript = resume.skillExtraction.extractedSkills.find((skill) => skill.name === 'JavaScript');
      const python = resume.skillExtraction.extractedSkills.find((skill) => skill.name === 'Python');
      const profile = new ProfileModel({
        user: ownerId,
        fullName: 'Test Student',
        skills: [
          { name: '  jAvAsCrIpT ', category: 'technical', proficiencyLevel: 'advanced', yearsOfExperience: 6 },
          { name: 'Manual Skill', category: 'soft', proficiencyLevel: 'intermediate', yearsOfExperience: 2 }
        ]
      });
      await profile.save();

      const reactPath = `/resume/${resume._id}/skills/${react._id}`;
      const foreignApproval = await app.request(otherId, `${reactPath}/approve`, { method: 'POST' });
      assert.equal(foreignApproval.status, 404);
      assert.equal(react.reviewStatus, 'pending');

      const invalidId = await app.request(ownerId, `/resume/${resume._id}/skills/not-an-id/approve`, {
        method: 'POST'
      });
      assert.equal(invalidId.status, 404);

      const approval = await app.request(ownerId, `${reactPath}/approve`, { method: 'POST' });
      assert.equal(approval.headers.get('location'), '/skill-review?review=approved');
      const approvedProfile = ProfileModel.records.get(ownerId);
      assert.equal(approvedProfile.skills.length, 3);
      assert.equal(approvedProfile.skills[0].proficiencyLevel, 'advanced');
      assert.equal(approvedProfile.skills[0].yearsOfExperience, 6);
      assert.equal(approvedProfile.skills[1].name, 'Manual Skill');
      const addedReact = approvedProfile.skills.find((skill) => skill.name === 'React');
      assert.equal(addedReact.proficiencyLevel, 'not_assessed');
      assert.equal(addedReact.yearsOfExperience, undefined);
      assert.equal(react.reviewStatus, 'approved');
      assert.ok(react.approvedAt instanceof Date);

      const repeatedApproval = await app.request(ownerId, `${reactPath}/approve`, { method: 'POST' });
      assert.equal(repeatedApproval.headers.get('location'), '/skill-review?review=existing');
      assert.equal(ProfileModel.records.get(ownerId).skills.filter((skill) => skill.name === 'React').length, 1);

      const duplicateApproval = await app.request(ownerId, `/resume/${resume._id}/skills/${javascript._id}/approve`, {
        method: 'POST'
      });
      assert.equal(duplicateApproval.headers.get('location'), '/skill-review?review=existing');
      assert.equal(ProfileModel.records.get(ownerId).skills.length, 3);
      assert.equal(javascript.reviewStatus, 'approved');

      const pythonPath = `/resume/${resume._id}/skills/${python._id}`;
      const invalidEdit = await app.request(ownerId, `${pythonPath}/edit`, {
        method: 'POST',
        body: new URLSearchParams({ name: ' ', category: 'forged' })
      });
      assert.equal(invalidEdit.status, 302);
      assert.equal(invalidEdit.headers.get('location'), '/skill-review?review=invalid');
      assert.equal(python.reviewStatus, 'pending');

      const edit = await app.request(ownerId, `${pythonPath}/edit`, {
        method: 'POST',
        body: new URLSearchParams({ name: ' Django ', category: 'Backend Technologies', evidence: 'forged' })
      });
      assert.equal(edit.headers.get('location'), '/skill-review?review=edited');
      assert.equal(python.name, 'Python');
      assert.equal(python.category, 'Programming Languages');
      assert.equal(python.reviewedName, 'Django');
      assert.equal(python.reviewedCategory, 'Backend Technologies');
      assert.equal(python.evidence, 'Python');

      const rejected = await app.request(ownerId, `${pythonPath}/reject`, { method: 'POST' });
      assert.equal(rejected.headers.get('location'), '/skill-review?review=rejected');
      assert.equal(python.reviewStatus, 'rejected');
      assert.ok(python.rejectedAt instanceof Date);
      const rejectedApproval = await app.request(ownerId, `${pythonPath}/approve`, { method: 'POST' });
      assert.equal(rejectedApproval.headers.get('location'), '/skill-review?review=approved');
      assert.equal(python.reviewStatus, 'approved');
      assert.equal(ProfileModel.records.get(ownerId).skills.find((skill) => skill.name === 'Django').proficiencyLevel, 'not_assessed');
      assert.equal(resume.skillExtraction.extractedSkills.find((skill) => skill._id.equals(python._id)).evidence, 'Python');

      const rejectedAgain = await app.request(ownerId, `${pythonPath}/reject`, { method: 'POST' });
      assert.equal(rejectedAgain.headers.get('location'), '/skill-review?review=already-approved');
      const page = await app.request(ownerId, '/skill-review');
      const html = await page.text();
      assert.match(html, /Original: Python · Programming Languages/);
      assert.match(html, /Evidence is preserved/);
      assert.match(html, /Not assessed/);
    } finally {
      await app.close();
    }
  });
});

test.skip('bulk approval feature removed', async () => {
  await withTemporaryDirectory(async (storageDirectory) => {
    const ResumeModel = createFakeResumeModel();
    const ProfileModel = createFakeProfileModel();
    const runTransaction = createFakeTransaction(ResumeModel, ProfileModel);
    const app = await startTestApp({
      storageDirectory,
      ResumeModel,
      ProfileModel,
      controllerOptions: { runTransaction }
    });
    const ownerId = new mongoose.Types.ObjectId().toString();
    const otherId = new mongoose.Types.ObjectId().toString();

    try {
      const resume = await uploadAndExtractResume(app, ownerId, 'React Python');
      const react = resume.skillExtraction.extractedSkills.find((skill) => skill.name === 'React');
      const python = resume.skillExtraction.extractedSkills.find((skill) => skill.name === 'Python');
      const profile = new ProfileModel({
        user: ownerId,
        fullName: 'Test Student',
        skills: [{ name: 'react', category: 'technical', proficiencyLevel: 'expert', yearsOfExperience: 9 }]
      });
      await profile.save();
      const bulkPath = `/resume/${resume._id}/skills/approve`;

      const invalid = await app.request(ownerId, bulkPath, {
        method: 'POST',
        body: new URLSearchParams([
          ['selectedSkillIds', react._id.toString()],
          ['selectedSkillIds', new mongoose.Types.ObjectId().toString()]
        ])
      });
      assert.equal(invalid.status, 404);
      assert.equal(react.reviewStatus, 'pending');
      assert.equal(python.reviewStatus, 'pending');
      assert.equal(ProfileModel.records.get(ownerId).skills.length, 1);

      const unauthorized = await app.request(otherId, bulkPath, {
        method: 'POST',
        body: new URLSearchParams({ selectedSkillIds: react._id.toString(), userId: ownerId })
      });
      assert.equal(unauthorized.status, 404);
      assert.equal(react.reviewStatus, 'pending');

      const malformed = await app.request(ownerId, bulkPath, {
        method: 'POST',
        body: new URLSearchParams({ selectedSkillIds: 'invalid' })
      });
      assert.equal(malformed.headers.get('location'), '/skill-review?review=invalid');

      const bulk = await app.request(ownerId, bulkPath, {
        method: 'POST',
        body: new URLSearchParams([
          ['selectedSkillIds', react._id.toString()],
          ['selectedSkillIds', python._id.toString()]
        ])
      });
      assert.equal(bulk.headers.get('location'), '/skill-review?review=bulk-1-1');
      assert.equal(react.reviewStatus, 'approved');
      assert.equal(python.reviewStatus, 'approved');
      const savedSkills = ProfileModel.records.get(ownerId).skills;
      assert.equal(savedSkills.length, 2);
      assert.equal(savedSkills[0].proficiencyLevel, 'expert');
      assert.equal(savedSkills[0].yearsOfExperience, 9);
      assert.equal(savedSkills[1].name, 'Python');
      assert.equal(savedSkills[1].proficiencyLevel, 'not_assessed');

      const emptyBulk = await app.request(ownerId, bulkPath, { method: 'POST' });
      assert.equal(emptyBulk.headers.get('location'), '/skill-review?review=invalid');
    } finally {
      await app.close();
    }
  });
});

test.skip('approval transaction feature removed', async () => {
  await withTemporaryDirectory(async (storageDirectory) => {
    const ResumeModel = createFakeResumeModel();
    const ProfileModel = createFakeProfileModel();
    const runTransaction = createFakeTransaction(ResumeModel, ProfileModel);
    const app = await startTestApp({
      storageDirectory,
      ResumeModel,
      ProfileModel,
      controllerOptions: { runTransaction }
    });
    const ownerId = new mongoose.Types.ObjectId().toString();

    try {
      const resume = await uploadAndExtractResume(app, ownerId, 'React');
      const react = resume.skillExtraction.extractedSkills.find((skill) => skill.name === 'React');
      ProfileModel.failSave = true;
      const failed = await app.request(ownerId, `/resume/${resume._id}/skills/${react._id}/approve`, {
        method: 'POST'
      });
      assert.equal(failed.status, 500);
      const storedResume = ResumeModel.records.get(String(resume._id));
      assert.equal(storedResume.skillExtraction.extractedSkills.id(String(react._id)).reviewStatus, 'pending');
      assert.equal(ProfileModel.records.has(ownerId), false);
      assert.match(await failed.text(), /Unable to approve this resume skill/);

      ProfileModel.failSave = false;
      ResumeModel.failSave = true;
      const resumeWriteFailure = await app.request(ownerId, `/resume/${resume._id}/skills/${react._id}/approve`, {
        method: 'POST'
      });
      assert.equal(resumeWriteFailure.status, 500);
      assert.equal(
        ResumeModel.records.get(String(resume._id)).skillExtraction.extractedSkills.id(String(react._id)).reviewStatus,
        'pending'
      );
      assert.equal(ProfileModel.records.has(ownerId), false);
    } finally {
      ProfileModel.failSave = false;
      ResumeModel.failSave = false;
      await app.close();
    }
  });
});

test('failed file cleanup leaves the resume record intact', async () => {
  await withTemporaryDirectory(async (storageDirectory) => {
    const ResumeModel = createFakeResumeModel();
    const app = await startTestApp({
      storageDirectory,
      ResumeModel,
      controllerOptions: {
        removeFile: async () => {
          throw new Error('injected cleanup failure');
        }
      }
    });
    const userId = new mongoose.Types.ObjectId().toString();

    try {
      const upload = await app.request(userId, '/resume/upload', {
        method: 'POST',
        body: createUploadForm(makePdf(), 'resume.pdf', PDF_MIME_TYPE)
      });
      assert.equal(upload.status, 302);
      const resume = [...ResumeModel.records.values()][0];
      const deletion = await app.request(userId, `/resume/${resume._id}/delete`, { method: 'POST' });
      assert.equal(deletion.status, 500);
      assert.equal(ResumeModel.records.size, 1);
      assert.match(await deletion.text(), /Unable to delete the resume safely/);
    } finally {
      await app.close();
    }
  });
});

test('database save failure removes the newly uploaded private file', async () => {
  await withTemporaryDirectory(async (storageDirectory) => {
    const ResumeModel = {
      async create() {
        throw new Error('injected database failure');
      },
      async find() {
        return [];
      }
    };
    const app = await startTestApp({ storageDirectory, ResumeModel });
    const userId = new mongoose.Types.ObjectId().toString();

    try {
      const upload = await app.request(userId, '/resume/upload', {
        method: 'POST',
        body: createUploadForm(makePdf(), 'resume.pdf', PDF_MIME_TYPE)
      });

      assert.equal(upload.status, 500);
      assert.match(await upload.text(), /Unable to save the resume record/);
      assert.deepEqual(await fs.readdir(storageDirectory), []);
    } finally {
      await app.close();
    }
  });
});

test('PDF and DOCX extraction handle empty and malformed documents safely', async () => {
  await withTemporaryDirectory(async (directory) => {
    const emptyPdfPath = path.join(directory, 'empty.pdf');
    const malformedPdfPath = path.join(directory, 'malformed.pdf');
    const emptyDocxPath = path.join(directory, 'empty.docx');
    const malformedDocxPath = path.join(directory, 'malformed.docx');
    await fs.writeFile(emptyPdfPath, makePdf(''));
    await fs.writeFile(malformedPdfPath, Buffer.from('%PDF-not-a-valid-document'));
    await fs.writeFile(emptyDocxPath, await makeDocx(''));
    await fs.writeFile(malformedDocxPath, Buffer.concat([
      Buffer.from([0x50, 0x4b, 0x03, 0x04]),
      Buffer.from('invalid')
    ]));

    await validateResumeSignature(emptyPdfPath, PDF_MIME_TYPE);
    assert.equal(await extractResumeText(emptyPdfPath, PDF_MIME_TYPE), '');
    await validateResumeSignature(emptyDocxPath, DOCX_MIME_TYPE);
    assert.equal(await extractResumeText(emptyDocxPath, DOCX_MIME_TYPE), '');
    await assert.rejects(extractResumeText(malformedPdfPath, PDF_MIME_TYPE));
    await assert.rejects(validateResumeSignature(malformedDocxPath, DOCX_MIME_TYPE));
  });
});

test('private file cleanup is idempotent and rejects untrusted stored names', async () => {
  await withTemporaryDirectory(async (directory) => {
    const storedFilename = `${crypto.randomUUID()}.pdf`;
    await fs.writeFile(path.join(directory, storedFilename), 'private');
    await removeResumeFile(storedFilename, directory);
    await removeResumeFile(storedFilename, directory);
    await assert.rejects(removeResumeFile('../outside.pdf', directory));
    assert.deepEqual(await fs.readdir(directory), []);
  });
});
