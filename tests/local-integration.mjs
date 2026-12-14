// Only for a new, disposable local PostgreSQL instance with the V16 schema.
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
assert.equal(
  process.env.DATABASE_URL,
  "postgresql://tester@127.0.0.1:55432/postgres",
);
assert.equal(process.env.LOCAL_DISPOSABLE, "yes");
const db = new PrismaClient();
const base = "http://127.0.0.1:3216";
function client() {
  let cookie = "";
  return async (route, body, expect = 200) => {
    const response = await fetch(base + "/api/" + route, {
      method: body ? "POST" : "GET",
      headers: { "content-type": "application/json", cookie },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (response.headers.has("set-cookie"))
      cookie = response.headers.get("set-cookie").split(";")[0];
    const obj = await response.json();
    if (expect)
      assert.ok(
        response.status === expect,
        route + " " + response.status + " " + obj.error,
      );
    return { ...obj, status: response.status };
  };
}
const a = client(),
  b = client(),
  admin = client(),
  password = randomUUID(),
  username = "test" + randomUUID().slice(0, 8);
try {
  await a("study", null, 401);
  await a("admin/presentation", null, 401);
  await a(
    "auth/register",
    { username: "lewis", password, daoHieu: "Chặn" },
    409,
  );
  const account = { username, password, daoHieu: "Sơn Ca" };
  const { user } = await a("auth/register", account, 0);
  assert(user?.id);
  const other = await b(
    "auth/register",
    { ...account, username: username + "b" },
    0,
  );
  assert(other.user?.id);
  await a("auth/logout", {});
  await a("auth/login", { username, password: "invalid" }, 401);
  await a("auth/login", account);
  const next = randomUUID();
  await a("auth/password", { current: password, next, confirm: next });
  await a("auth/logout", {});
  await a("auth/login", account, 401);
  await a("auth/login", { username, password: next });
  await a("admin/thien-dao", { action: "add_exp", amount: 2000 }, 403);
  await a("admin/presentation", null, 403);
  console.log("PASS register/login/logout/password/role");
  const start = (mode = "FOCUS") =>
    a(
      "sessions/start",
      {
        mode,
        plannedMinutes: 15,
        subjectCode: "dao0",
        companionCode: "chibi17",
      },
      201,
    ).then((x) => x.session);
  const [s, j] = await Promise.all([start(), start()]);
  assert.equal(s.id, j.id);
  assert.equal(s.companionCode, null);
  const route = "sessions/" + s.id;
  await b(route + "/complete", {}, 404);
  await a(route + "/complete", {}, 400);
  await a(route + "/pause", { pause: true });
  assert((await a("auth/me")).activeSession.pausedAt);
  await a(route + "/complete", {}, 400);
  await a(route + "/pause", { pause: false });
  const expire = async (id) =>
    db.focusSession.update({
      where: { id },
      data: { startedAt: new Date(Date.now() - 920000) },
    });
  await expire(s.id);
  const pair = await Promise.all([
    a(route + "/complete", {}, 0),
    a(route + "/complete", {}, 0),
  ]);
  assert.deepEqual(pair.map((x) => x.status).sort(), [200, 409]);
  assert.equal(pair.find((x) => x.ok).expEarned, 50);
  const rest = await start("SHORT_BREAK");
  await expire(rest.id);
  assert.equal((await a("sessions/" + rest.id + "/complete", {})).expEarned, 0);
  const canceled = await start();
  await a("sessions/" + canceled.id + "/cancel", {});
  const study = await a("study");
  assert.equal(study.rows.length, 1);
  assert.equal(study.rows[0].code, "dao0");
  assert.equal((await b("study")).rows.length, 0);
  console.log(
    "PASS concurrent start, timer, pause, resume, concurrent complete, rest, cancel, subject, isolation",
  );
  const backup = await a("backup/export");
  delete backup.status;
  assert(backup.signature);
  await a(
    "backup/import",
    { ...backup, user: { ...backup.user, currentExp: 600000 } },
    403,
  );
  await b("backup/import", backup, 403);
  await a("backup/import", backup);
  assert.equal((await a("study")).rows.length, 1);
  console.log("PASS signed backup roundtrip and isolation");
  const passwordHash = await bcrypt.hash(password, 10);
  const fixture = await db.user.findUnique({ where: { username: "lewis" } });
  if (fixture) assert.equal(fixture.daoHieu, "Thiên Đạo Lewis · QA");
  if (!fixture)
    await db.user.create({
      data: {
        username: "lewis",
        daoHieu: "Thiên Đạo Lewis · QA",
        passwordHash,
      },
    });
  else
    await db.user.update({ where: { id: fixture.id }, data: { passwordHash } });
  const { user: master } = await admin("auth/login", {
    username: "lewis",
    password,
  });
  assert(master.isThienDao);
  assert.equal((await admin("admin/presentation")).allowed, true);
  const act = (action, params = {}) =>
    admin("admin/thien-dao", { action, ...params });
  for (const action of [
    "set_realm",
    "fill_next_realm",
    "add_exp",
    "add_stones",
    "set_stats",
    "broadcast_log",
    "set_daily_quote",
    "clear_daily_quote",
  ]) {
    await act(action, {
      level: 13,
      amount: 5000,
      message: "V16 local QA",
      streakDays: 7,
    });
  }
  const cross = await admin("cultivation/breakthrough", { boostSteps: 6 });
  assert(
    cross.success && cross.isMajorBreakthrough && cross.newRealm.level === 14,
  );
  await act("set_realm", { level: 1 });
  await act("fill_next_realm");
  const minor = await admin("cultivation/breakthrough", {});
  assert(minor.success && !minor.isMajorBreakthrough);
  let failed = false;
  for (let i = 0; i < 18 && !failed; i++) {
    await act("set_realm", { level: 45 });
    await act("fill_next_realm");
    const x = await admin("cultivation/breakthrough", {});
    if (!x.success) {
      assert.equal(x.droppedRealm.level, 44);
      failed = true;
    }
  }
  assert(failed);
  await act("set_realm", { level: 13 });
  await act("fill_next_realm");
  console.log("PASS 8 admin actions, major and minor success, real failure");
  if (process.env.BROWSER) {
    const { browserQA } = await import(process.env.BROWSER);
    await browserQA(base, password, { username, password: next });
  }
} finally {
  await db.$disconnect();
}
