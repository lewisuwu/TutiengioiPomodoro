import {getVietnamDateKey} from "@/lib/realms";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
};

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401, headers: NO_STORE_HEADERS });
  }

  const tasks = await prisma.task.findMany({
    where: { userId: user.id },
    orderBy: [{ status: "desc" }, { createdAt: "desc" }],
  });

  return NextResponse.json({ tasks }, { headers: NO_STORE_HEADERS });
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
    }

    const body = await request.json();
    if (Array.isArray(body.plan)) {
      const today=getVietnamDateKey();
      const day=typeof body.day==="string" ? body.day : "";
      const validDay=/^\\d{4}-\\d{2}-\\d{2}$/.test(day) && !Number.isNaN(Date.parse(day+"T00:00:00Z")) && new Date(Date.parse(day+"T00:00:00Z")).toISOString().slice(0,10)===day && day>=today;
      const plan: {title:string;period:string;targetSessions:number}[]=body.plan;
      if(!validDay || !plan.length || plan.length>40 || plan.some(t=>!t || typeof t.title!=="string" || !t.title.trim() || t.title.length>120 || !["Sáng","Chiều & tối"].includes(t.period) || !Number.isInteger(t.targetSessions) || t.targetSessions<1 || t.targetSessions>20)){
        return NextResponse.json({error:"Kiểm tra ngày và nội dung kế hoạch."},{status:400});
      }
      const tasks=await prisma.$transaction(plan.map(t=>prisma.task.create({data:{
        userId:user.id,title:t.title.trim(),targetSessions:t.targetSessions,category:day+" · "+t.period
      }})));
      return NextResponse.json({tasks},{status:201});
    }
    const title = String(body.title || "").trim();
    const category = String(body.category || "Tu Luyện").trim().slice(0, 24);
    const targetSessions = Math.max(1, Math.min(20, Number(body.targetSessions) || 2));

    if (!title || title.length > 120) {
      return NextResponse.json(
        { error: "Nội dung nhiệm vụ cần từ 1 đến 120 ký tự." },
        { status: 400 }
      );
    }

    const task = await prisma.task.create({
      data: {
        userId: user.id,
        title,
        category,
        targetSessions,
      },
    });

    return NextResponse.json({ task }, { status: 201 });
  } catch (err) {
    console.error("Create task error:", err);
    return NextResponse.json(
      { error: "Không thể tạo nhiệm vụ." },
      { status: 500 }
    );
  }
}
