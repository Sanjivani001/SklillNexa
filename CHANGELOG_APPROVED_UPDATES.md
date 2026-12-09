# Approved functionality updates

Date: 2026-12-09

## Implemented

- Removed the landing page **Check API** button while retaining the dashboard link and the existing health endpoint.
- Added a Gmail SMTP password reset flow with six-digit cryptographic OTPs, SHA-256 OTP storage, five-minute expiry, single use, five verification attempts, resend cooldown and hourly limit, generic account responses, endpoint rate limits, reset-page CSRF tokens, bcrypt password update, and deletion of matching MongoDB session records.
- Added a reusable Nodemailer email service with HTML and text content and a transport verification method. Automated email checks use a mock transport and do not send messages.
- Resume skill extraction remains available on `/resume`; the skill-review and approval workflow has been removed.
- Added server-side adaptive question-count mapping for the latest completed attempt of the same user, skill, and difficulty. Question selection avoids duplicate IDs and uses only available bank entries. The UI displays recommended and available counts.
- Added automated checks for adaptive score bands, unique selection, OTP generation and hashing, SMTP configuration, mocked email content, and password-reset schema constraints.

## New files

- `models/PasswordReset.js`
- `services/emailService.js`
- `services/passwordResetService.js`
- `controllers/passwordResetController.js`
- `views/pages/forgot-password.ejs`
- `views/pages/verify-otp.ejs`
- `views/pages/new-password.ejs`
- `tests/passwordReset.test.js`

## Updated files

- `app.js`, `routes/webRoutes.js`, `routes/resumeRoutes.js`
- `controllers/authController.js`, `controllers/assessmentController.js`, `controllers/resumeController.js`
- `models/AssessmentAttempt.js`
- `services/assessmentEngine.js`, `services/questionBank.js`
- `views/pages/home.ejs`, `views/pages/login.ejs`, `views/pages/resume.ejs`, `views/pages/assessments.ejs`, `views/pages/assessment-attempt.ejs`, `views/pages/dashboard.ejs`, `views/partials/navbar.ejs`
- `tests/assessmentWorkflow.test.js`, `tests/careerAssessment.test.js`, `tests/resume.test.js`
- `package.json`, `package-lock.json`, `.env.example`, `README.md`

## Verification

- `npm test`: **63 passed, 0 failed**.
- `npm run build`: passed (Tailwind CSS v4.3.5).
- JavaScript `node --check` and EJS compilation: passed.
- Local isolated render check for forgot-password, OTP, and new-password pages: passed.
- Application startup was attempted using an intentionally unreachable `mongodb://127.0.0.1:1/skillnexa_startup_check` URI. It correctly failed database connection; full startup and HTTP route verification need a reachable MongoDB instance. No real database or user records were accessed.
- No Gmail message was sent. SMTP delivery still requires the account owner to configure a Gmail App Password locally and follow the README procedure.

## SMTP configuration and test procedure

Set `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587`, `SMTP_SECURE=false`, `SMTP_USER=incomeproject842@gmail.com`, `SMTP_FROM="SkillNexa <incomeproject842@gmail.com>"`, and add the Gmail App Password as `SMTP_PASS` in the local `.env`. The `.env` file was not modified. `.env.example` contains placeholders only.

With MongoDB running and SMTP configured, start the application, open `/forgot-password`, enter an email address you control, and complete the code verification and password update. A connection-only verification command is documented in README; it does not send a message. Automated tests use mocked email transport.

## Known limitations and remaining tasks

- The original question bank contains only **one genuine question per skill and difficulty**. The adaptive counts are calculated and shown, but follow-up attempts safely receive only that one available unique question. Counts of 20–100 require authoring and validating additional real questions; the system does not pad the assessment or claim those counts are available.
- The current `StudentActivity` history records assessment completion but does not provide a separate validity flag; the adaptive lookup uses the latest `status: submitted` attempt scoped to user, skill, and difficulty.
- Full SMTP delivery and live MongoDB startup were not tested because the local app password and reachable database were not supplied/configured in this environment.
- SMTP sender email address and `SMTP_FROM` follow the provided account; Gmail may enforce sender identity restrictions for the authenticated mailbox.
- npm reported 3 dependency advisories (2 moderate, 1 high) after adding Nodemailer. They were not auto-fixed because dependency-wide upgrades were outside the requested functionality work.
