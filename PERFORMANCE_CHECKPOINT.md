# PERFORMANCE CHECKPOINT — TĨNH TÂM TIÊN LỘ

- **Baseline Commit**: `4cae0eb` (`origin/main` — `https://github.com/lewisuwu/TutiengioiPomodoro`)
- **Date**: 2026-12-15
- **Testing Environment**: Production-mode local build (`next build --webpack && next start -p 3002`) + isolated local PostgreSQL 16 Docker container (`300` completed `FocusSession` rows seeded for test user `perfbench`). Live Vercel/Neon production telemetry is NOT accessible from this VM and is explicitly marked accordingly.

## 1. Measured Bottlenecks (Root Causes in `4cae0eb`)
1. **Unauthenticated Boot DB Round-Trips (`src/app/api/auth/me/route.ts`)**: `ensureWorldSeeded()` ran 3 Prisma `count()` queries *before* checking whether an auth cookie existed, penalizing cold/unauthenticated loads and Neon wakeups. `logReturnIfBoot()` also ran before returning.
2. **Sequential Login Overhead (`src/app/api/auth/login/route.ts`)**: `buildUserSessionPayload(user)` executed before `setAuthCookie(user.id)` and `recordUserJoinedOnce()` blocked the HTTP login response with 2 extra `worldLog` queries.
3. **Unbounded Session Scan (`src/lib/userProfile.ts`)**: `buildUserSessionPayload()` fetched *every* historical completed `FocusSession` row for the user on every login and `/api/auth/me` call just to compute `totalFocusMinutes`, `totalCompletedSessions`, and a 7-day chart.
4. **Auth Form Contention & Duplicate Submits (`src/components/AuthGate.tsx`)**: `/api/sects` was fetched eagerly even on login, and rapid double-clicks / Enter+click had no synchronous `inFlightRef` guard.
5. **Companion Picker Main-Thread Freeze (`src/components/Figures.tsx`, `src/components/ExpandedVisuals.tsx`)**: Opening the companion cursor picker or companion gallery mounted 27–54 `<CompanionSprite>` canvases simultaneously, downloading full-res portraits and running synchronous CPU BFS flood-fill over ~1.8M–3.6M pixels on the main thread, despite pre-baked 3–8 KB transparent PNGs already existing at `/cursors/<id>-80-0.png`.
6. **Per-Click Full-Document Style Thrashing (`src/components/cursor16.ts`)**: Left-clicking while a companion cursor was active mutated `--pal-cursor` on `<html>` 4 times in 178ms (`0ms`, `55ms`, `113ms`, `178ms`), forcing full-document style recalculation across `html.pal-cursor body *` 4 times per click; `spawnClickFx` also mutated `left`/`top` layout properties instead of compositor-only `translate3d`.
7. **Uncached Static Cursor Assets (`next.config.ts`)**: `/cursors/*.png`, `/companions/*`, and `/images/*` served with `Cache-Control: public, max-age=0`, forcing revalidation on switches.
8. **Oversized Initial JS Bundle (`src/components/TuTienApp.tsx`)**: `ExpandedVisuals`, `WorldPlaza`, `CultivationCodex`, `DongPhuSettings`, `ThienDaoPanel`, and `ThienDaoAuraCanvas` were statically imported into the initial `app/page` chunk (`520.6 KB`), even on the Login screen.

## 2. Modified Files
- `src/app/api/auth/me/route.ts`
- `src/app/api/auth/login/route.ts`
- `src/lib/userProfile.ts`
- `src/components/AuthGate.tsx`
- `src/components/cursor16.ts`
- `src/components/Figures.tsx`
- `src/components/ExpandedVisuals.tsx`
- `src/components/TuTienApp.tsx`
- `src/app/globals.css`
- `src/app/v16.css`
- `next.config.ts`
- `PERFORMANCE_CHECKPOINT.md` (new)

## 3. Before vs After Measurements (Local Prod Build + PG16, 300 Sessions)
| Metric | Baseline (`4cae0eb`) | Optimized | Delta |
|---|---:|---:|---:|
| Initial `app/page` JS chunk | `520.6 KB` | `267.8 KB` | **−48.6% (−252.8 KB)** |
| `@e965/xlsx` in client chunks | `0` | `0` | Verified server-only |
| Static `/cursors/0-64-0.png` `Cache-Control` | `public, max-age=0` | `public, max-age=31536000, immutable` | Eliminated revalidation |
| Cold unauth `GET /api/auth/me?boot=1` | `29.0 ms` (3+ DB queries) | `19.8 ms` (**0 DB queries**) | **−31.7%** (huge Neon cold-start win) |
| Warm unauth `GET /api/auth/me?boot=1` (avg 7) | `17.1 ms` | `14.9 ms` | **−12.9%** |
| Warm `POST /api/auth/login` (median 7, bcrypt intact) | `162.5 ms` | `155.2 ms` | **−4.5%** (bcrypt ~135ms preserved) |
| Warm auth `GET /api/auth/me` (avg / median 7) | `22.0 ms` / `21.1 ms` | `17.2 ms` / `16.6 ms` | **−21.8% / −21.3%** |
| Companion cursor picker `<canvas>` flood-fills | `27` (54 with gallery) | `0` (`27` lazy `<img>`) | **−100% CPU flood-fill** |
| Per-click `:root` `--pal-cursor` recalcs | `4` per left-click | `0` per left-click | **−100% style thrashing** |

## 4. Verification Results
- `npx tsc --noEmit`: **PASS**
- Unit & regression suite (`tests/*.mjs`, `tests/*.test.ts`): **PASS** (`138 / 138` passed, `0` failed, including all 27×3 cursor PNG tests, P0 Safe Merge, and UIT Academic Knowledge tests)
- `npm run build` (`validate:cursors` + `prisma generate` + `next build --webpack`): **PASS**
- Real Browser E2E on `http://localhost:3002`: **PASS** (11/11 checks passed: invalid login, valid login + rapid double-click, 27 `<img>` companion cursors with 0 `<canvas>`, rapid switching `chibi0`→`chibi5`→`chibi12`→`chibi26` latest-wins, sizes `48`/`64`/`80`, click responsiveness over controls/inputs/selects, F5 reload persistence, Pomodoro active across tab switches to Học Phủ & Thiên Cơ Các, zero app console errors)
- Live Vercel / Neon production telemetry: **BLOCKED** (no production credentials/access in VM)

## 5. Protected Scope Verified Unchanged
- `prisma/schema.prisma`: untouched (0 schema changes, 0 migrations)
- `src/components/BreakthroughModal.tsx`: untouched
- All 27 custom cursors, 8 themes, cultivation formulas, UIT GPA/Credit/Exemption/Safe Merge engines, Gemini router, auth & bcrypt security: preserved intact.

## 6. Remaining Blockers / Next Action
- **User Action Required**: Upload/merge `PERFORMANCE_HOTFIX_CHANGED_FILES.zip` (or `PERFORMANCE_HOTFIX_FULL_SOURCE.zip`) to `main` on GitHub and verify Vercel deployment reaches `Ready` status; optionally verify live warm/cold login latency on Neon after deploy.
