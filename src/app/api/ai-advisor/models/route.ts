import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { parsePreferences } from "@/lib/realms";
import {
  discoverGeminiModels,
  getGeminiRouterConfig,
  getModelHealthSnapshot,
  VERIFIED_FREE_MODEL_SPECS,
} from "@/lib/geminiClient";

export const dynamic = "force-dynamic";
export const revalidate = 0;

/**
 * GET /api/ai-advisor/models
 * Returns verified free model list, configured routing chain, live availability status
 * (cooldown state only — never fabricated Google quota metrics), and user's saved state metadata.
 */
export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 });
    }

    const prefs = parsePreferences(user.preferences);
    const cfg = getGeminiRouterConfig();
    const health = getModelHealthSnapshot();
    const hasApiKey = Boolean((process.env.GEMINI_API_KEY ?? "").trim());

    const discovery = await discoverGeminiModels();
    const models = Object.values(VERIFIED_FREE_MODEL_SPECS).map((spec) => ({
      ...spec,
      isPrimary: spec.id === cfg.primaryModel,
      isFallback: cfg.fallbackModels.includes(spec.id),
      isAdvanced: spec.id === cfg.advancedModel,
      available: discovery.models.includes(spec.id) && (health[spec.id]?.available ?? true),
      cooldownRemainingMs: health[spec.id]?.cooldownRemainingMs ?? 0,
      unavailableReason: !hasApiKey ? "Chưa cấu hình GEMINI_API_KEY"
        : discovery.status !== 200 ? "Không xác minh được ListModels"
        : !discovery.models.includes(spec.id) ? "Không có generateContent trong ListModels"
        : health[spec.id]?.reason,
    }));

    return NextResponse.json({
      ok: true,
      hasApiKey,
      config: cfg,
      models,
      savedState: prefs.aiAdvisorState
        ? {
            conversationId: prefs.aiAdvisorState.conversationId,
            contextVersion: prefs.aiAdvisorState.contextVersion,
            routingMode: prefs.aiAdvisorState.routingMode,
            manualModelId: prefs.aiAdvisorState.manualModelId,
            checkpoint: Object.values(prefs.aiAdvisorState.checkpoints ?? {})
              .filter(c => c.status === "paused_quota" || c.status === "in_progress")
              .sort((a,b) => b.updatedAt.localeCompare(a.updatedAt))[0],
            messages: prefs.aiAdvisorState.messages.slice(-16),
          }
        : null,
    });
  } catch {
    return NextResponse.json({ error: "Không thể tải danh sách model." }, { status: 500 });
  }
}
