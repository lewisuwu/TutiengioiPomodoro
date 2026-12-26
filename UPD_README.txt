UPDATE PACKAGE — Pomodoro Statistics Dashboard

Replace these files in your repository, keeping the exact paths:
- src/components/ProgressStatsPanel.tsx
- src/components/PomodoroAltar.tsx
- src/app/v16.css

Then commit and push the changes to GitHub.

Notes:
- No database migration is required.
- No new dependency is required.
- Existing study records and Pomodoro logic are preserved.
- The weekly target is derived from the existing daily target (daily target × 7).
- Session history displays only fields available in the current study API (date, duration, subject/task code, companion code); no fabricated start times are shown.
