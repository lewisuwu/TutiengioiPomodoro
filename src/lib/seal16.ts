import { createHmac, timingSafeEqual, createHash } from "node:crypto";
export function seal(id: string, value: unknown) {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw Error("JWT_SECRET chưa được cấu hình");
  return createHmac("sha256", secret)
    .update("v16-backup:" + id + ":" + JSON.stringify(value))
    .digest("hex");
}
export function verified(id: string, body: Record<string, unknown>) {
  const { signature, ...payload } = body;
  if (typeof signature !== "string") {
    // One explicitly verified V15 archive per operator configuration.
    return (
      process.env.V15_BACKUP_SHA256 ===
      createHash("sha256").update(JSON.stringify(payload)).digest("hex")
    );
  }
  return (
    /^[a-f0-9]{64}$/.test(signature) &&
    timingSafeEqual(Buffer.from(signature), Buffer.from(seal(id, payload)))
  );
}
