import type { UitGpaProfile } from "./uitGpaEngine";

export function revisionOf(profile?: UitGpaProfile) {
  return profile?.revision ?? profile?.updatedAt ?? (profile ? "legacy" : null);
}

function numeric(input: unknown, max: number) {
  return typeof input === "number" && Number.isFinite(input) && input >= 0 && input <= max;
}
function grade(input: unknown) {
  return input == null || numeric(input, 10);
}

export function validProfile(profile: UitGpaProfile | null): profile is UitGpaProfile {
  if (!profile || typeof profile.activeSemester !== "string" ||
      !numeric(profile.targetGpa4, 4) || !Array.isArray(profile.courses) ||
      profile.courses.length > 800 || (profile.scope != null && typeof profile.scope !== "string") ||
      (profile.gradeViewMode != null && !["excel","cards"].includes(profile.gradeViewMode))) return false;
  const ids = new Set<string>();
  return profile.courses.every((c) => {
    if (!c || typeof c.id !== "string" || !c.id || ids.has(c.id)) return false;
    ids.add(c.id);
    return typeof c.name === "string" && typeof c.semester === "string" &&
      typeof c.courseCode === "string" && (c.classCode == null || typeof c.classCode === "string") &&
      Number.isInteger(c.credits) && numeric(c.credits, 100) && typeof c.locked === "boolean" &&
      ["official","projected","pending"].includes(c.status) &&
      [c.courseExempt, c.examExempt, c.recognitionConfirmed, c.excludedFromGpa].every(
        flag => flag == null || typeof flag === "boolean"
      ) &&
      (c.recognizedCredits == null || numeric(c.recognizedCredits, c.credits)) &&
      (c.recognitionEvidence == null || typeof c.recognitionEvidence === "string") &&
      (!c.recognitionConfirmed || (!!c.recognitionEvidence?.trim() && !!c.recognizedCredits)) &&
      grade(c.manualFinal10) && grade(c.targetScore10) && grade(c.minPassScore10) &&
      !!c.scores && !!c.weights && typeof c.scores === "object" && typeof c.weights === "object" &&
      !Array.isArray(c.scores) && !Array.isArray(c.weights) &&
      Object.values(c.scores).every(grade) &&
      Object.values(c.weights).every(w => w == null || numeric(w, 100)) &&
      (c.customComponents == null || (Array.isArray(c.customComponents) &&
        c.customComponents.every(item => item && typeof item.id==="string" && typeof item.name==="string" && grade(item.score) && numeric(item.weight, 100) &&
          (item.subItems == null || (Array.isArray(item.subItems) &&
            item.subItems.every(sub => sub && grade(sub.score) && (sub.weight == null || numeric(sub.weight, 100))))))));
  });
}
