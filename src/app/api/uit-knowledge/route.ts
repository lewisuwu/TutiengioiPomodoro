import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { parsePreferences } from "@/lib/realms";
import {
  buildKnowledgeStatusSummary,
  createInitialAcademicKnowledgeState,
} from "@/lib/uit/knowledge-provider";
import {
  isSyncCacheExpired,
  rollbackKnowledgeVersion,
  runRegulationSyncCheck,
} from "@/lib/uit/regulation-sync";
import type { StudentAcademicProfile, UitProgramType, UitTrainingType } from "@/lib/uit/academic-rules";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const ALLOWED_PROGRAMS: readonly UitProgramType[] = [
  "chuong_trinh_chuan",
  "chuong_trinh_tai_nang",
  "chuong_trinh_tien_tien",
  "chuong_trinh_tieng_anh",
  "chuong_trinh_chat_luong_cao",
  "chua_xac_nhan",
];

const ALLOWED_TRAINING: readonly UitTrainingType[] = ["chinh_quy", "vb2", "lien_thong", "khac"];

export async function GET(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
    }

    const prefs = parsePreferences(user.preferences);
    const courses = prefs.gpaProfile?.courses ?? [];
    let knowledge = prefs.academicKnowledge ?? createInitialAcademicKnowledgeState();

    const url = new URL(request.url);
    const allowLazy = url.searchParams.get("lazy") === "1";

    // Free-infrastructure lazy refresh: only runs lightweight conditional HEAD checks when cache expired (never calls Gemini AI)
    if (allowLazy && isSyncCacheExpired(knowledge.syncState)) {
      const result = await runRegulationSyncCheck({
        state: knowledge.syncState,
        force: false,
      });
      if (!result.skippedBecauseFresh) {
        knowledge = { ...knowledge, syncState: result.nextState };
        await prisma.user.update({
          where: { id: user.id },
          data: {
            preferences: JSON.stringify({
              ...prefs,
              academicKnowledge: knowledge,
            }),
          },
        });
      }
    }

    const summary = buildKnowledgeStatusSummary({
      profile: knowledge.profile,
      syncState: knowledge.syncState,
      courses,
    });

    return NextResponse.json({
      ok: true,
      summary,
      knowledge,
    });
  } catch (err) {
    console.error("GET /api/uit-knowledge error:", err);
    return NextResponse.json(
      { error: "Không thể tải trạng thái Thiên Cơ Đạo Tàng." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
    }

    const body = (await request.json().catch(() => ({}))) as {
      action?: "check_updates" | "update_profile" | "rollback" | "dismiss_pending";
      profile?: Partial<StudentAcademicProfile>;
      syncIntervalDays?: number;
      pendingId?: string;
    };

    const prefs = parsePreferences(user.preferences);
    const courses = prefs.gpaProfile?.courses ?? [];
    let knowledge = prefs.academicKnowledge ?? createInitialAcademicKnowledgeState();

    if (body.action === "check_updates") {
      const nextSyncState =
        typeof body.syncIntervalDays === "number" && Number.isFinite(body.syncIntervalDays)
          ? {
              ...knowledge.syncState,
              syncIntervalDays: Math.max(1, Math.min(30, Math.round(body.syncIntervalDays))),
            }
          : knowledge.syncState;

      const checkResult = await runRegulationSyncCheck({
        state: nextSyncState,
        force: true,
      });
      knowledge = {
        ...knowledge,
        syncState: checkResult.nextState,
      };
      await prisma.user.update({
        where: { id: user.id },
        data: {
          preferences: JSON.stringify({
            ...prefs,
            academicKnowledge: knowledge,
          }),
        },
      });
      const summary = buildKnowledgeStatusSummary({
        profile: knowledge.profile,
        syncState: knowledge.syncState,
        courses,
      });
      return NextResponse.json({
        ok: true,
        summary,
        checkResult: {
          checkedCount: checkResult.checkedCount,
          changedUrls: checkResult.changedUrls,
          unreachableUrls: checkResult.unreachableUrls,
        },
      });
    }

    if (body.action === "update_profile" && body.profile) {
      const p = body.profile;
      const nextProgram: UitProgramType =
        p.program && ALLOWED_PROGRAMS.includes(p.program) ? p.program : knowledge.profile.program;
      const nextTraining: UitTrainingType =
        p.trainingType && ALLOWED_TRAINING.includes(p.trainingType)
          ? p.trainingType
          : knowledge.profile.trainingType;
      const nextCohort =
        typeof p.admissionCohort === "number" && p.admissionCohort >= 2015 && p.admissionCohort <= 2035
          ? Math.round(p.admissionCohort)
          : knowledge.profile.admissionCohort;

      const nextProfile: StudentAcademicProfile = {
        ...knowledge.profile,
        university: "UIT",
        degreeLevel: "dai_hoc",
        major: typeof p.major === "string" && p.major.trim() ? p.major.trim().slice(0, 80) : knowledge.profile.major,
        program: nextProgram,
        admissionCohort: nextCohort,
        academicYear:
          typeof p.academicYear === "string" && p.academicYear.trim()
            ? p.academicYear.trim().slice(0, 20)
            : knowledge.profile.academicYear,
        semester:
          typeof p.semester === "string" && p.semester.trim()
            ? p.semester.trim().slice(0, 32)
            : knowledge.profile.semester,
        classCode:
          typeof p.classCode === "string" ? p.classCode.trim().slice(0, 32) || undefined : knowledge.profile.classCode,
        trainingType: nextTraining,
        curriculumVersion:
          typeof p.curriculumVersion === "string" && p.curriculumVersion.trim()
            ? p.curriculumVersion.trim().slice(0, 32)
            : knowledge.profile.curriculumVersion,
        userConfirmed: true,
        updatedAt: new Date().toISOString(),
      };

      knowledge = {
        ...knowledge,
        profile: nextProfile,
      };
      await prisma.user.update({
        where: { id: user.id },
        data: {
          preferences: JSON.stringify({
            ...prefs,
            academicKnowledge: knowledge,
          }),
        },
      });
      const summary = buildKnowledgeStatusSummary({
        profile: knowledge.profile,
        syncState: knowledge.syncState,
        courses,
      });
      return NextResponse.json({ ok: true, summary });
    }

    if (body.action === "rollback") {
      const rb = rollbackKnowledgeVersion(knowledge.syncState);
      if (rb.ok) {
        knowledge = { ...knowledge, syncState: rb.nextState };
        await prisma.user.update({
          where: { id: user.id },
          data: {
            preferences: JSON.stringify({
              ...prefs,
              academicKnowledge: knowledge,
            }),
          },
        });
      }
      const summary = buildKnowledgeStatusSummary({
        profile: knowledge.profile,
        syncState: knowledge.syncState,
        courses,
      });
      return NextResponse.json({ ok: rb.ok, reason: rb.reason, summary });
    }

    if (body.action === "dismiss_pending" && body.pendingId) {
      knowledge = {
        ...knowledge,
        syncState: {
          ...knowledge.syncState,
          pendingReview: knowledge.syncState.pendingReview.filter((x) => x.id !== body.pendingId),
        },
      };
      await prisma.user.update({
        where: { id: user.id },
        data: {
          preferences: JSON.stringify({
            ...prefs,
            academicKnowledge: knowledge,
          }),
        },
      });
      const summary = buildKnowledgeStatusSummary({
        profile: knowledge.profile,
        syncState: knowledge.syncState,
        courses,
      });
      return NextResponse.json({ ok: true, summary });
    }

    return NextResponse.json({ error: "Hành động không hợp lệ." }, { status: 400 });
  } catch (err) {
    console.error("POST /api/uit-knowledge error:", err);
    return NextResponse.json(
      { error: "Không thể cập nhật Thiên Cơ Đạo Tàng lúc này." },
      { status: 500 }
    );
  }
}
