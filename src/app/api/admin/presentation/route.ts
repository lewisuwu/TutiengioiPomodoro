import { getCurrentUser } from "@/lib/auth";

export async function GET() {
  const user = await getCurrentUser();
  const allowed = !!user && !user.isBot && user.username.toLowerCase() === "lewis";
  return Response.json({ allowed }, {
    status: allowed ? 200 : user ? 403 : 401,
    headers: { "Cache-Control": "private, no-store" },
  });
}
