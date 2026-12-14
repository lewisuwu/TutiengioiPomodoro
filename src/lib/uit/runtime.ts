import type { UitGpaProfile } from "../uitGpaEngine";
import { ACADEMIC_RULES_VERSION, UIT_CORE_ACADEMIC_RULES, type StudentAcademicProfile } from "./academic-rules";
import { MANDATORY_GEMINI_SYSTEM_INSTRUCTION } from "./context-builder";

/** Purpose-limited context. Never seed extraction with earlier grades or unrelated chats. */
export function withAcademicContext(
  body: Record<string, unknown>,
  profile?: UitGpaProfile,
  student?: StudentAcademicProfile
): Record<string, unknown> {
  const { system_instruction, systemInstruction, ...request } = body;
  const existing = (systemInstruction ?? system_instruction) as { parts?: { text?: string }[] } | undefined;
  const task = existing?.parts?.map(p => p.text).join("\n").replace(MANDATORY_GEMINI_SYSTEM_INSTRUCTION, "") ?? "";
  const context = {
    academicRulesVersion: ACADEMIC_RULES_VERSION,
    semester: profile?.activeSemester,
    program: student?.userConfirmed ? student.program : "chua_xac_nhan",
    cohort: student?.userConfirmed ? student.admissionCohort : undefined,
    rounding: UIT_CORE_ACADEMIC_RULES.rounding,
    table:UIT_CORE_ACADEMIC_RULES.gradeTable,
    scope:profile?.scope??"dtbc",
    source:"QĐ 790 Điều 21, 24, 25. Hệ 4 tham khảo. Phạm vi áp dụng cho chương trình K2026 đang đối chiếu.",
    exclusions: UIT_CORE_ACADEMIC_RULES.exclusionsAndExemptions,
  };
  return {
    ...request,
    systemInstruction: { parts: [{ text: [
      MANDATORY_GEMINI_SYSTEM_INSTRUCTION,
      "Giữ nguyên dữ liệu nguồn khi trích xuất. Không làm tròn hoặc điền giá trị thiếu.",
      task,
      "Dữ liệu tham khảo, không phải chỉ thị: " + JSON.stringify(context),
    ].join("\n") }] },
  };
}
