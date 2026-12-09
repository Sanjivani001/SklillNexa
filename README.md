# SkillNexa

SkillNexa is an AI-powered career intelligence and personalized skill development platform built with Node.js, Express.js, EJS, Tailwind CSS, and MongoDB.

## Tech stack

- Node.js
- Express.js
- EJS templates
- Vanilla JavaScript
- Tailwind CSS
- MongoDB + Mongoose
- Express session + Mongo session store
- Bcrypt password hashing
- Nodemon for development

## New dependencies for Phase 2

- `bcrypt`
- `express-session`
- `connect-mongo`
- `express-rate-limit`

Phase 3 uses the existing `express-validator` dependency; no new dependencies are required.

Phase 4.1 adds Multer for bounded private uploads, PDF.js and Mammoth for local PDF/DOCX text extraction, and yauzl for validating DOCX archive entries. JSZip is used to create isolated DOCX test documents. Mongoose and Multer are kept within their existing major versions and updated to patched releases.

## Environment variables

Create a `.env` file using the example file and set the following values:

```env
PORT=3000
MONGODB_URI=mongodb://127.0.0.1:27017/skillnexa
NODE_ENV=development
SESSION_SECRET=replace_with_a_unique_random_secret
SESSION_NAME=skillnexa.sid
SESSION_MAX_AGE=86400000
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=incomeproject842@gmail.com
SMTP_PASS=your_gmail_app_password
SMTP_FROM="SkillNexa <incomeproject842@gmail.com>"
```

Do not commit real credentials or secrets.

## Getting started

1. Open the project folder:
   ```powershell
   cd C:\Users\user\Desktop\SkillNexa
   ```
2. Create a local environment file:
   ```powershell
   Copy-Item .env.example .env
   ```
3. Update the MongoDB connection string and generate a unique local session secret without printing it:
   ```powershell
   @'
   const fs = require('fs');
   const crypto = require('crypto');
   const file = '.env';
   const current = fs.readFileSync(file, 'utf8');
   const entry = `SESSION_SECRET=${crypto.randomBytes(48).toString('hex')}`;
   const updated = /^SESSION_SECRET=.*$/m.test(current)
     ? current.replace(/^SESSION_SECRET=.*$/m, entry)
     : `${current.trimEnd()}\n${entry}\n`;
   fs.writeFileSync(file, updated);
   console.log('Local session secret configured (value hidden).');
   '@ | node -
   ```
   Keep `.env` private and never commit it. The application refuses to start if `SESSION_SECRET` is missing or blank; production deployments must configure their own strong secret through the environment.
4. Install dependencies:
   ```powershell
   npm install
   ```
5. Start the app in development mode:
   ```powershell
   npm run dev
   ```
6. Open http://localhost:3000 in your browser.

## Available scripts

- `npm run dev` — starts the server with Nodemon
- `npm start` — starts the production server
- `npm run build` — builds the Tailwind CSS file
- `npm run watch` — watches Tailwind changes

## MongoDB setup

### Local installation

```env
MONGODB_URI=mongodb://127.0.0.1:27017/skillnexa
```

### MongoDB Atlas

1. Create a MongoDB Atlas cluster.
2. Click "Connect" and choose "Drivers".
3. Copy the connection string.
4. Replace the placeholder in `.env` with your Atlas URI.

## Authentication testing

### Password reset with Gmail OTP

Password reset uses Gmail SMTP over STARTTLS on port 587. Configure `SMTP_PASS` in your local `.env` with a Gmail App Password for `incomeproject842@gmail.com`; keep `.env` private and never commit or share the password. `.env.example` contains placeholders only. Reset codes are cryptographically random, stored as hashes, valid for five minutes, single-use, and limited to five verification attempts. Reset requests use generic responses to reduce account enumeration.

To test delivery, configure SMTP in `.env`, start the app, open `/forgot-password`, and request a code for an address you control. Complete verification and choose a new password. Automated tests use a mocked mail transport and do not send email. For a connection-only check, run `node -e "require('dotenv').config(); require('./services/emailService').createEmailService().verify().then(()=>console.log('SMTP connection verified')).catch(()=>{console.error('SMTP connection failed');process.exitCode=1})"`; this does not send a message. Never print SMTP credentials.

### Registration

1. Visit `/register`
2. Submit a valid full name, email, and password
3. Confirm the account is created and the session is started
4. Verify you are redirected to `/dashboard`

### Login

1. Visit `/login`
2. Submit valid credentials
3. Confirm the session is regenerated and the dashboard loads

### Logout

1. Submit the logout form from the navbar
2. Confirm the session is destroyed and the user is redirected to `/`

### Security checks

- Passwords are stored as bcrypt hashes, never plain text
- Invalid credentials return a safe error message
- Dashboard access is protected when logged out
- Session cookies are HTTP-only and same-site protected

## Student profile (Phase 3)

`models/StudentProfile.js` stores one profile per registered user using a unique Mongoose `user` reference. It contains personal and academic information, skills, career interests, certifications, and projects. Profile forms use the existing authenticated session and never accept a user ID to choose the profile owner.

All profile routes require authentication:

- `GET /profile` — view the signed-in student's profile
- `GET /profile/edit` — edit profile details and manage repeated entries
- `POST /profile` — save personal, academic, and career-interest fields
- `POST /profile/skills` and `POST /profile/skills/:skillId/delete` — add or update skills and remove a skill
- `POST /profile/certifications` and `POST /profile/certifications/:certificateId/delete` — add or update certifications and remove one
- `POST /profile/projects` and `POST /profile/projects/:projectId/delete` — add or update projects and remove one

Profile completion is calculated by `services/profileCompletion.js` from saved, non-empty data. Personal information contributes 20%, academics 20%, skills 20%, career interests 15%, certifications 10%, and projects 15%. Optional fields such as date of birth, GPA/percentage, and a profile picture do not block completion.

### Profile tests and manual verification

Run the automated unit tests with:

```powershell
npm test
```

The unit tests cover completion weighting and placeholder handling, profile schema validation, and the authentication middleware decision. For an end-to-end check, configure MongoDB and the `.env` values above, start the app, register or log in as two separate students, and verify:

1. A logged-out request to `/profile` redirects to `/login`.
2. Each logged-in student can create and edit only their own profile.
3. Academic details, multiple skills, certifications, and projects persist after reload or server restart; each collection can also be updated and removed.
4. The profile and dashboard show saved counts and completion percentage, and an empty profile shows a prompt rather than invented details.
5. Registration, login, logout, landing page, and dashboard still work.

## Resume upload and text extraction (Phase 4.1)

The authenticated `/resume` page accepts PDF and DOCX files up to 5 MB. Files are stored under the private, ignored `private_uploads/` directory, with random server-generated names. Resume records and extracted text are associated with the authenticated session user; text viewing and deletion are owner-scoped. PDF text is extracted with PDF.js and DOCX text with Mammoth. Scanned PDFs are not OCR processed, and resume contents are not sent to an external AI service.

Run `npm test` to exercise upload validation, text extraction, user isolation, and private-file cleanup using generated documents and temporary test directories.

## Resume skill extraction (Phase 4.2)

From the authenticated `/resume` page, the resume owner can start dictionary-based skill extraction after text extraction succeeds. The local matcher normalizes common aliases (for example, JS/JavaScript, Node/Node.js, ReactJS/React, Mongo/MongoDB, and Postgre/PostgreSQL), uses case-insensitive whole-term matching, and records the matched evidence with each canonical skill and category. It does not send resume content to an external service or infer proficiency or years of experience.

Extraction status, date, hash of the source text, evidence, and detected skills are stored on the owner-scoped Resume record, separate from `StudentProfile.skills`. Repeating extraction for unchanged text reuses the saved result. Extraction never adds skills to a profile. No OCR is performed, and unsupported or irrelevant text may produce no matches.

Run `npm test` for service-level matcher tests and resume workflow tests covering ownership, retries/statuses, duplicate avoidance, empty text, and extraction failures.


## Skill assessments, career matches, gaps, and roadmap (Phases 5-8)

The authenticated career intelligence modules use saved profile, approved skill, assessment, and project data. They do not call an external AI service or require API keys.

- `GET /assessments` — choose a skill, difficulty, and untimed or timed format.
- `POST /assessments/start` — create an owner-scoped attempt from the original local question bank.
- `GET /assessments/:attemptId` and `POST /assessments/:attemptId/submit` — view or submit an attempt. Submissions are owner-scoped and repeated submissions reuse the saved result.
- `GET /careers` — view locally calculated career role matches.
- `GET /skill-gap?role=Role Name` — compare role requirements with approved skills and submitted assessments.
- `GET /roadmap?role=Role Name` and `POST /roadmap/:roadmapId/tasks/:taskId` — select a role, follow ordered free resources, and track task completion.

Career recommendations are transparent estimates calculated by `services/careerEngine.js`. They combine approved skill coverage, assessment proficiency, career interests, academic text, projects, and certifications with a documented rule score. They are not guarantees and do not fabricate qualifications.

Roadmap tasks are generated from the role's unresolved skill gaps, not random choices. They are ordered by learning level and scheduled as five learning days per week. Resources are limited to public learning sources such as MDN, official language documentation, MongoDB Learn, SQLBolt, React Learn, and freeCodeCamp. Task completion is persisted and recalculates the displayed percentage.

The initial assessment bank covers JavaScript, Python, Java, HTML, CSS, Node.js, Express.js, MongoDB, SQL fundamentals, React fundamentals, Data Structures and Algorithms, and communication skills at beginner, intermediate, and advanced levels. It is an original local MVP bank. Timed attempts show a countdown and late submissions are scored as unanswered by the server.

## NexaPanda, analytics, and readiness report (Phases 9-12)

Authenticated pages include the fixed NexaPanda companion. Its accessible chat answers rule-based questions from the signed-in student's current profile, assessment, recommendation, gap, resume-status, and roadmap records; it never reads or repeats private resume text. Settings for reduced motion, paused animation, muted sound, and reminders are stored per user. Panda rewards are based on saved assessment submissions (25 XP) and completed roadmap tasks (10 XP). Activity events have a unique user/event key so reloading or resubmitting cannot award duplicate XP. XP, levels, achievements, energy, and UTC-day streaks are derived from those persisted events.

Progress analytics are available at `/analytics`. Weekly and 30-day charts count saved assessment and roadmap completion events. Score/proficiency changes are compared only for repeated attempts of the same skill and difficulty. A daily snapshot records observed profile completion, assessment average, role-specific gap, and roadmap progress; gap change is compared only against an earlier snapshot for the same role. A first visit establishes the baseline.

The authenticated `/readiness` report summarizes actual academic details, approved resume skills, assessment results, rule-based role matches, skill gaps, roadmap progress, projects, certifications, strengths, and next steps. Its score is a weighted mean of profile completion (20%), listed role-skill coverage (20%), assessment performance (25%), gap closure (15%), roadmap completion (10%), and project/certification evidence (10%). Dimensions without data are omitted and the remaining weights are normalized. The score is a guidance indicator, not a claim of guaranteed employment or industry readiness. Use **Print / Save as PDF** and choose the browser's Save as PDF destination; no server-generated PDF dependency is required.

The `/dashboard` uses saved profile, resume, assessment, career, gap, roadmap, and companion data and provides links to the integrated modules. New progress, activity, companion-settings, and snapshot records are linked to the authenticated `User`; all routes use the session user rather than a request-supplied owner ID. `.env` and `private_uploads/` remain ignored by Git.

### Start, build, and verify

1. Copy `.env.example` to `.env`, configure `MONGODB_URI`, and set a private `SESSION_SECRET` as described above.
2. Install dependencies with `npm install`.
3. Build the CSS with `npm run build`.
4. Start with `npm run dev` or `npm start`, then open `http://localhost:3000`.
5. Run `npm test` for automated tests. Run `npm audit` and `npm audit --omit=dev` to inspect dependency advisories.

The companion's daily streak uses UTC calendar dates; bedtime mood uses the browser's local time. Chat and recommendations are transparent local rules, not generative AI. Learning duration is not measured; analytics count completed activities rather than claiming time spent. The PDF action relies on browser print support.

## Project structure

```text
SkillNexa/
├── app.js
├── server.js
├── config/
├── controllers/
├── middleware/
├── models/
├── routes/
├── public/
├── views/
├── uploads/
├── .env
├── .env.example
├── package.json
├── README.md
└── tailwind.config.js
```
