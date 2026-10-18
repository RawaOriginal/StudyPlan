# StudyPlan

StudyPlan is a focused, colourful study workspace—not a game-like children's app. It combines a responsive React + TypeScript interface, Supabase authentication and private data storage, and Groq-powered study coaching/document interpretation. It is designed for deployment as a standalone website on Vercel.

## Features implemented

- **Authentication and onboarding:** Supabase email/password sign-up and sign-in; grade, curriculum, second language, and sixth/elective subject are stored in the user's profile.
- **Curriculum intelligence:** `src/lib/curriculum-intelligence.ts` recognises common subject aliases and distinguishes a generic slot such as “Second Language” or “Subject 6” from an actual subject. Ambiguous labels are not silently assigned; students can confirm the language/elective in Settings.
- **AI Study Coach:** authenticated `/api/study-coach` route uses the student's profile and recent parsed documents as context. The server instructs the model not to invent subjects, chapters, dates, or curriculum rules.
- **Syllabus and datesheet analysis:** `/api/parse-document` accepts PDF, PNG, JPG, TXT, and CSV files up to 3 MB. It extracts structured subjects, chapters, exams, questions, and warnings. Original file bytes are processed in the request and not stored by this endpoint; extracted metadata is saved to the user's private `study_documents` row.
- **Review before applying:** extracted details appear in Syllabus & Datesheet. Only after the student confirms are valid exam dates and chapter tasks added. Generic/ambiguous subject slots remain unresolved until the profile provides evidence.
- **AI exam planning:** `/api/generate-plan` uses confirmed future exams, reviewed documents, profile details, and the daily study goal to propose up to 24 sessions. The client validates the returned fields and saves tasks under the authenticated user.
- **Persistent study tasks, exams, reminders, profile, documents, and focus sessions:** Supabase when signed in; local browser storage for guest-mode tasks/reminders/sessions.
- **Focus timer and progress:** completed 25-minute focus sessions are logged in `study_sessions`; the progress graph uses actual recorded focus sessions. Task completion and subject summaries use saved task records.
- **Reminders:** saved reminders are checked while the app is open. Browser notifications are requested when supported and permitted. A closed browser cannot reliably deliver reminders without a separate push/email delivery service.
- **Privacy controls:** row-level security in `supabase/schema.sql`; delete document records; account deletion route requiring a server-only Supabase service-role key.
- **Responsive design and reduced-motion support:** restrained transitions, subject colours, charts, mobile navigation, and a focused visual hierarchy.

## Requirements

- Node.js 20 or newer
- A Supabase project
- A Groq API key with access to a compatible text model and vision model
- A Vercel account for production hosting (or use Vite locally for frontend-only preview)

## Run locally

1. Extract this project and run `npm install`.
2. Copy `.env.example` to `.env.local` and fill in your Supabase URL and publishable/anon key.
3. In the Supabase SQL Editor, run the complete `supabase/schema.sql` file.
4. Add `GROQ_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` as server environment variables. Never add either secret to a `VITE_` variable or commit real values.
5. For API routes, use `npx vercel dev`. `npm run dev` runs the Vite frontend only and does not serve the `/api` routes.
6. Create a test account and test every flow before using real student data.

## Deploy to Vercel

1. Push the project to a private Git repository and import it into Vercel.
2. Set build command `npm run build` and output directory `dist`.
3. Add environment variables from `.env.example` in Vercel Project Settings. Keep `GROQ_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` server-only.
4. Run `supabase/schema.sql` in the Supabase SQL Editor.
5. In Supabase Auth URL Configuration, set the final site URL and add the Vercel preview/production redirect URLs you actually use.
6. Deploy and test with two separate accounts to verify that neither account can read or change the other's records.

## Environment variables

- `VITE_SUPABASE_URL` — public Supabase project URL
- `VITE_SUPABASE_ANON_KEY` — public anon/publishable key; database RLS remains mandatory
- `GROQ_API_KEY` — server-only Groq secret
- `SUPABASE_SERVICE_ROLE_KEY` — server-only key used solely by the authenticated account-deletion endpoint
- `GROQ_MODEL` — optional text model supported by your Groq account
- `GROQ_VISION_MODEL` — optional model that supports the image input path used by the parser
- `APP_ALLOWED_ORIGINS` — optional comma-separated origin allow-list for the coach API

## Important limitations and launch checklist

- **Not deployed yet:** this repository does not contain your credentials, and it has not been deployed to your Vercel/Supabase projects.
- **Model availability changes:** verify model names and image support in your Groq account before launch.
- **Reminder delivery:** browser notifications only work with permission and while the site is open; robust background delivery needs a push/email provider and scheduled server job.
- **Exam plan review:** the generated plan is a proposal. Students should check subjects and dates before relying on it.
- **Rate limits:** add per-user rate limiting/quotas and monitoring to the AI endpoints before public launch.
- **Minors' privacy:** publish an appropriate privacy notice and consent process for your target regions, minimise collected data, and define document-retention rules.
- **Security testing:** run the app's production build, inspect logs, test row-level security with multiple accounts, and confirm the service-role key is never exposed to browser bundles.
- **No school/board guarantee:** curriculum recognition is a helpful matching layer, not an official source of curriculum truth. Confirm ambiguous or conflicting information.

## Project structure

- `src/App.tsx` — main UI and app workflows
- `src/styles.css` — responsive visual system and animations
- `src/lib/curriculum-intelligence.ts` — deterministic subject matching
- `src/lib/supabase.ts` — browser-safe Supabase client
- `api/study-coach.ts` — authenticated AI coach
- `api/parse-document.ts` — authenticated syllabus/datesheet extraction
- `api/generate-plan.ts` — authenticated structured exam-plan generation
- `api/delete-account.ts` — authenticated account deletion using server-only admin credentials
- `supabase/schema.sql` — tables, RLS, and profile trigger

## Exam plans, tasks, and progress workflow

- **Generate exam plan:** requires a signed-in student, at least one upcoming confirmed exam, the Supabase schema, and `GROQ_API_KEY` configured on the server. The planner reads the student's profile, reviewed syllabus/date-sheet records, confirmed exams, daily goal, and existing tasks. Generated sessions are validated by the API and saved to `study_tasks`.
- **Avoid duplicate plans:** the UI compares generated sessions with the student's already-loaded tasks and prevents adding identical subject/title/time sessions again.
- **Saved tasks:** signed-in tasks are stored in Supabase and scoped by row-level security. Guest preview tasks are stored in that browser's local storage only. Tasks can be checked off and deleted from the My Study Plan page.
- **Progress:** task completion is based on `completed_at`; focus-time charts use rows recorded in `study_sessions`. Today's completion percentage is calculated from today's tasks, not all historical tasks.
- **Review before planning:** extracted exams and topics should be checked before confirmation. Generic labels such as “Second Language” and “Subject 6” are not treated as specific subjects unless the student has confirmed the mapping in their profile.

Before public launch, run `npm install` and `npm run build`, configure the environment variables in Vercel, execute `supabase/schema.sql` in the Supabase SQL Editor, and test sign-up, task CRUD, document review, exam-plan generation, and progress persistence with a real test account. Never commit real API keys.
