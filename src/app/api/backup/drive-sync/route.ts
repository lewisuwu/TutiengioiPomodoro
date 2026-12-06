import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { syncUserBackupToDrive } from "@/lib/driveBackup";

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const result = await syncUserBackupToDrive(
      user.id,
      typeof body.webhookUrl === "string" ? body.webhookUrl : undefined
    );

    if (!result.ok) {
      return NextResponse.json(
        { error: result.error || "Đồng bộ Google Drive thất bại." },
        { status: 400 }
      );
    }

    return NextResponse.json(result);
  } catch (err) {
    console.error("Drive sync error:", err);
    return NextResponse.json(
      { error: "Không thể kết nối tới Google Drive Script URL." },
      { status: 502 }
    );
  }
}
