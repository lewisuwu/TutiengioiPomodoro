import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { parsePreferences } from "@/lib/realms";
import {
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

    const models = Object.values(VERIFIED_FREE_MODEL_SPECS).map((spec) => ({
      ...spec,
      isPrimary: spec.id === cfg.primaryModel,
      isFallback: cfg.fallbackModels.includes(spec.id),
      isAdvanced: spec.id === cfg.advancedModel,
      available: hasApiKey ? (health[spec.id]?.available ?? true) : false,
      cooldownRemainingMs: health[spec.id]?.cooldownRemainingMs ?? 0,
      unavailableReason: hasApiKey ? health[spec.id]?.reason : "Chưa cấu hình GEMINI_API_KEY",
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
            checkpoints: prefs.aiAdvisorState.checkpoints,
          }
        : null,
    });
  } catch (err) {
    console.error("GET /api/ai-advisor/models error:", err);
    return NextResponse.json({ error: "Không thể tải danh sách model." }, { status: 500 });
  }
}
