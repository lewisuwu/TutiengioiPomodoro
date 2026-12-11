import { NextResponse } from "next/server";
import { clearAuthCookie, getCurrentUser } from "@/lib/auth";
import { clearUserJoinLock } from "@/lib/joinDedup";

export async function POST() {
  try {
    const user = await getCurrentUser();
    if (user) clearUserJoinLock(user.id);
  } catch {
    // ignore
  }
  await clearAuthCookie();
  return NextResponse.json({ ok: true });
}
