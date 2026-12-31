# Tu Tien Gioi Pomodoro Học Phủ Upgrade Patch

## New files

- `prisma/migrations/20261231000000_task_study_classification/migration.sql` — adds nullable task subject, topic, confidence, and a classification source default. Existing records and relationships are preserved.
- `tests/study-statistics.test.ts` — verifies Task titles, distinct task/session counts, elapsed time, and orphan fallback.

## Modified files

- `prisma/schema.prisma` — exposes persistent task classification fields.
- `src/app/api/study/route.ts` — provides user-scoped period aggregates, completion footprint, task-name joins, manual-safe Gemini classification, recap, and validated mindmap actions through the existing Gemini client.
- `src/app/api/tasks/[id]/route.ts` — supports manual subject/topic edits, canonicalizes duplicate subject names per user, and marks user selections as manual.
- `src/app/api/journal/route.ts` — calculates elapsed session duration and includes evening completion grouping in Vietnam time.
- `src/components/AcademyStudyFootprint.tsx` — adds subject/topic editing, achievement totals, week/month/year filters, date history, recap, and mindmap UI.
- `src/app/v16.css` — aligns the study panel and adds responsive styles for controls, task classification, recap, and mindmap.
- `src/lib/types.ts` — includes optional task classification fields.

## Deleted files

- None.

## Database and environment

- Migration required: yes. Apply the additive Prisma migration through the normal deployment process before deploying application code. It adds columns only and does not reset, delete, or rewrite existing user data.
- Gemini uses the existing server-side `GEMINI_API_KEY` and centralized `src/lib/geminiClient.ts` router. No new key or model configuration is introduced.
- The API bounds concurrent study AI calls to four and uses the existing router with a 20 second timeout. AI data is not cached because the project has no source revision for safe invalidation.

## GitHub update

1. Review this patch and back up the database using the repository's normal process.
2. Apply the included migration in the deployment workflow before serving the new code.
3. Copy the ZIP contents into the matching repository-relative paths.
4. Run the repository's `npm test`, `npm run lint`, and `npm run build`, plus `npx tsc --noEmit` where dependencies are installed.
5. Commit and push from your own GitHub workflow. This patch does not push or deploy.
