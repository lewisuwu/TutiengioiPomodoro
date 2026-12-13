# V15 Expanded — Thiên Môn Huyền Cảnh (release candidate)
Base: Tu-Tien-V14-Vercel-Full. No changes to API routes, Prisma schema, account/auth logic, EXP or unlock rules. Local-only cosmetic preferences per user.

## Scope and status (code, not browser acceptance)
| Feature | Status |
|---|---|
| Thần Long Giáng Thế | V14 renderer retained; new shared success overlay, no new dragon rig |
| Thượng Cổ Trận Pháp | Three rotating CSS rings during focus |
| Ngự Kiếm Phi Hành | Partial: simple tab motion, no flying sword scene |
| Thiên Môn Khai Mở | CSS gate overlay, not a new cinematic asset |
| Thiên Địa Dị Tượng | New decorative particle layer |
| Cảnh Giới Uy Áp | Partial: element aura and realm landscape, no unique aura per realm |
| Progress right | Desktop grid, mobile stack |
| Hero UI | Responsive grid and spacing |
| Tu Luyện Dị Tượng | Focus elapsed ratio drives ring opacity |
| Ngũ Hành Linh Căn | Five cosmetic aura colors; no gameplay effect |
| Bản Mệnh Pháp Bảo | Cosmetic glyphs unlocked at 1/5/10 hours; no inventory |
| Động Phủ Biến Hóa | Existing realm art used as background |
| Linh Thú Tương Tác 2.0 | Partial: focus/rest label and existing encouragement, no new sprites |
| Thiên Địa Luân Chuyển | Auto day/night plus manual rain/snow/petals/stars/mist/off |
| Thiên Đạo Sắc Phong | Partial: local derived titles at 10/100 hours, no award cinematic |
| Bế Quan Tu Luyện | Existing V14 zen mode retained; V15 controls hidden |
| Thiên Âm Tiên Nhạc | Partial: synthesized rain/wind, no music recordings; browser autoplay restrictions |
| Thiên Kiếp Biến Thể | Partial: realm-specific names plus V14 effects, not distinct new mechanics |
| 4 graphics levels | Low/medium/high/ultra cosmetic particle caps; low/medium canvas lite |
| Auto Graphics | Initial 1.5s frame sample; not continuous adaptation |
| Particle/animation | Caps, CSS hidden-tab pause, reduced motion; no benchmark |
| Preload | Existing next-realm asset helper called on realm change |
| Skip | Stop canvas/skip reveal; real result still waits for server and existing minimum 5.6s |
| VFX Gallery | 10 realm success/fail preview, uses existing preview branch |
| Cursor size | 48/64/80 native PNG frames; 80 upscaled from 64, browser support varies |
| Click FX | heart/star/flower/off (off disables particle, not bounce) |
| Dynamic favicon/title | Running session title, generated icon |
| Screenshot mode | Hide hero/content; exit button remains, OS screenshot manually |
| Regression | Static source checks only; production build/browser/database QA pending |

## Deployment
1. Back up current repository and database. Apply patch at root of V14, not V13. `git switch -c feature/v15-expanded`, copy files, `git add .`, `git commit -m "feat: V15 visual expansion"`, `git push -u origin feature/v15-expanded`.
2. Full zip contains entire V14 project plus changes. Keep existing environment variables and lockfile; use Node 22 and `npm ci`. Run `npx prisma generate`, `npx tsc --noEmit`, then `npx next build --webpack` on a test environment. Existing `npm run build` also executes prisma db push; do not point a preview at production DB. Deploy Vercel Preview with isolated database and existing environment variable names. Merge only after QA.
3. Test login/logout, password change, timer start/cancel/complete/reload, duplicate reward protection, realm advancement and failure, admin Lewis features, all 27 companion unlock thresholds, all cursor sizes and click modes, VFX previews without mutation, mobile layout, hidden tabs, low graphics, audio off, screenshot exit. Check console and actual FPS.
4. Rollback: revert merge or redeploy last V14 deployment. No DB migration introduced.
