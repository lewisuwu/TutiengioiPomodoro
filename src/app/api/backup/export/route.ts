import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { buildUserBackupPayload } from "@/lib/driveBackup";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
    }

    const payload = await buildUserBackupPayload(user.id);
    if (!payload) {
      return NextResponse.json({ error: "Không tìm thấy hồ sơ." }, { status: 404 });
    }

    const dateTag = new Date().toISOString().slice(0, 10);
    const filename = `tu-tien-${user.username}-${dateTag}.json`;

    return new NextResponse(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (err) {
    console.error("Backup export error:", err);
    return NextResponse.json(
      { error: "Không thể xuất Ngọc Giản sao lưu." },
      { status: 500 }
    );
  }
}
