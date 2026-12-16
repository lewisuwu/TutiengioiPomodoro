# Thiên Cơ Các — Project Audit (`docs/thien-co-cac/PROJECT_AUDIT.md`)

## 1. Verified Technology Stack (from `package.json`)
- **Framework**: Next.js `16.5.0` (App Router, `--webpack`)
- **UI**: React `19.3.1`, TypeScript `^5`, `lucide-react` `^1.88.0`, Vanilla CSS design tokens (`src/app/v16.css`, `src/app/globals.css`)
- **Database & Auth**: Prisma `6.19.3` (`@prisma/client`), PostgreSQL, `bcryptjs`, `jose` (JWT), `User.preferences` JSON storage (revision-based optimistic persistence)
- **Spreadsheets**: `@e965/xlsx` `0.20.3`
- **Testing**: `node --import tsx --test tests/*.test.ts` (`144/144` tests currently passing), ESLint `^10` (`eslint-config-next` `16.5.0`)

## 2. Core Modules & Data Flow
- **UI Components**:
  - `src/components/AcademyHall.tsx` — Root Thiên Cơ Các shell, KPI strip, Scope switcher, Grades table/cards, SAFE MERGE import, Optimizer (3 strategies + inline editable expected scores), dynamic sub-tabs.
  - `src/components/AcademyAnalyticsTab.tsx` — Dynamically loaded Analytics & sandboxed What-If Simulator.
  - `src/components/CourseWeightsTab.tsx` — Assessment component weights, 1-click presets, 0 ms local syllabus parser + AI image/PDF extraction, LT↔TH quick switch.
  - `src/components/StudyPlannerTab.tsx` — Deterministic & AI study schedule planner + Pomodoro launch.
  - `src/components/AiAdvisorChat.tsx` — Conversational AI Quân Sư with multi-model routing (`gemini-3.5-flash-lite` → `gemini-3.1-flash-lite` → `gemini-4-hydrogen`), verified GPA/study plan apply cards, checkpoint recovery.
  - `src/components/UitKnowledgeDashboard.tsx` — Collapsible UIT Academic Profile & Regulation sync.
- **Engines & APIs**:
  - `src/lib/uitGpaEngine.ts`, `src/lib/multiCoursePriorityEngine.ts`, `src/lib/gpaPersistence.ts`, `src/lib/transcriptParser.ts`, `src/lib/syllabusParser.ts`, `src/lib/studyPlannerEngine.ts`, `src/lib/geminiClient.ts`, `src/lib/sharedContextEngine.ts`
  - `src/app/api/gpa/import/route.ts`, `src/app/api/gpa/weights-lookup/route.ts`, `src/app/api/ai-advisor/chat/route.ts`, `src/app/api/ai-advisor/models/route.ts`, `src/app/api/study-planner/generate/route.ts`

## 3. Verified Skills Installed
- `.agents/skills/gemini-frontend-design/SKILL.md` (Google Gemini — Safe / Low Risk)
- `.agents/skills/ui-ux-pro-max/SKILL.md` (UI/UX Pro Max — Safe / Low Risk)
- `.agents/skills/saas-academic-design-system/SKILL.md` & `.agents/skills/academic-dashboard-ux/SKILL.md` (Antigravity registry + workspace)

## 4. Protected Invariants (Non-Negotiable)
1. Never convert `null` missing scores to `0`; preserve `0` as a valid score.
2. Never overwrite `official` or `locked` courses with simulations/projections.
3. Preserve SAFE MERGE, revision-based persistence, UIT GPA math (`790/QĐ-ĐHCNTT`, `1393/QĐ-ĐHCNTT`), LT/TH separation (`IT001.R11` vs `IT001.R11.1`), exemptions (`M`/`BL`), and recognized credits.
4. No Prisma schema changes or unrelated modifications outside Thiên Cơ Các.

## 5. Identified Gaps to Address in This Rebuild
1. **Xianxia Design System Identity**: Current CSS uses generic teal/slate colors; needs cohesive **Xianxia Scholarly Palette** (Dark: Obsidian `#0a0f14`, Deep Jade `#0e1c1b`, Emerald `#10b981`, Antique Gold `#d4af68`, Muted Ivory `#efe8d8`; Light: Jade White `#f7f9f7`, Warm Ivory `#fbf8f1`, Soft Emerald `#1b6b56`, Antique Gold `#9c742c`, Ink `#1c211e`) with subtle ornamental hairline accents (cloud/jade-slip dividers) and zero heavy glow/clutter.
2. **Product Concept Clarity**: Add clear dual-label Xianxia + Practical Academic framing (`天機閣 · Thiên Cơ Các`, `Tu vi (GPA)`, `Cảnh giới (Mục tiêu)`, `Học vụ`, `Thiên Cơ suy diễn (Tối ưu & Mô phỏng)`, `Trọng số`, `Nhiệm vụ tu luyện`, `Quân Sư AI`) + quick theme indicator / clarity without forcing lore knowledge.
3. **Quân Sư AI Upgrade**:
   - Enrich `AiAdvisorChat.tsx` with a live **Structured Academic Context Pill Strip** (showing exact Official GPA, Projected GPA, Target, Missing Scores count, and Source-of-Truth badge so users see what real data Quân Sư is reading!).
   - Expand quick contextual strategic prompts across all 5 advisor roles (GPA Advisor, Performance Analyst, Course Strategy, Study Planner, What-If Scenario) + 1-click "Xóa hội thoại" clear button + clearer verified-data vs AI-explanation framing.
