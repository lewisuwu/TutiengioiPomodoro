// Only for local disposable PostgreSQL, as in tests/local-integration.mjs.
import { PrismaClient } from "@prisma/client";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
assert.equal(process.env.DATABASE_URL, "postgresql://tester@127.0.0.1:55432/postgres");
assert.equal(process.env.LOCAL_DISPOSABLE, "yes");
const db = new PrismaClient();
function client() {
  let cookie = "";
  return async (action, body, expected = 200) => {
    const response = await fetch("http://127.0.0.1:3216/api/auth/" + action, {
      method: !body ? "GET" : action === "me" ? "PATCH" : "POST",
      headers: { cookie, "content-type": "application/json" },
      body: body && JSON.stringify(body),
    });
    if (response.headers.has("set-cookie")) cookie = response.headers.get("set-cookie").split(";")[0];
    const data = await response.json();
    if (expected) assert.equal(response.status, expected, action + " " + response.status + " " + data.error);
    return { ...data, status: response.status };
  };
}
const a = client(), b = client();
const account = { username: "qa" + randomUUID().slice(0,8), password: randomUUID(), daoHieu: "Sơn Ca" };
const courseCodes = ["CS005","IT001.R11.CTTA.2","IT001.R11.CTTA","SS003","SS006","MA003","MA006","IEL04","IEL05"];
const profile = {
  targetGpa4: 3.8, activeSemester: "HK1 2026-2027", gradeViewMode:"cards", scope:"dtbctl",
  updatedAt: new Date().toISOString(), revision: randomUUID(),
  courses: courseCodes.map((code,i) => ({
    id: String(i), name: code, courseCode: code.split(".")[0], classCode: code,
    semester: "HK1 2026-2027", credits: [1,1,3,2,2,3,4,6,6][i],
    scores: {qt:i===0?0:null, gk:[null,null,null,null,6.5,10,10,null,null][i], th:null, da:null, ck:null},
    weights: {qt:0,gk:0,th:0,da:0,ck:0}, status:"pending", locked:false,
    ...(i>6 ? {recognizedCredits:6, recognitionConfirmed:true, recognitionEvidence:"test", excludedFromGpa:true, courseExempt:true} : {}),
  })),
};
try {
  await a("me", {}, 401);
  const { user } = await a("register", account, 0);
  assert(user?.id);
  await b("register", { ...account, username: account.username+"b" }, 0);
  const patch = { expectedAccount:user.id, baseRevision:null, preferences:{gpaProfile:profile} };
  await b("me", patch, 403);
  assert.equal((await b("me")).user.preferences.gpaProfile, undefined);
  const invalid = structuredClone(patch);
  invalid.preferences.gpaProfile.courses[2].scores.qt = 11;
  await a("me", invalid, 422);
  assert.equal((await a("me", patch)).revision,profile.revision);
  assert.equal((await a("me", patch)).revision,profile.revision);
  await a("me", {preferences:{defaultFocusMinutes:30}});
  await a("logout",{});
  await a("login",account);
  assert.deepEqual((await a("me")).user.preferences.gpaProfile,profile);
  const read = async () => JSON.parse((await db.user.findUniqueOrThrow({where:{id:user.id}})).preferences).gpaProfile;
  assert.deepEqual(await read(),profile);
  console.log("PASS GPA-DB-1 auth, isolation, validation, idempotency, logout/login and direct DB persistence");
  const variants = [3.7,3.9].map(targetGpa4 => ({...profile,targetGpa4,revision:randomUUID()}));
  const results = await Promise.all(variants.map(gpaProfile => a("me",{...patch,baseRevision:profile.revision,preferences:{gpaProfile}},0)));
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
  assert.deepEqual(await read(),variants[results.findIndex(r=>r.status===200)]);
  await a("me",patch,409);
  console.log("PASS GPA-DB-2 concurrent writers and stale retry rejection");
} finally { await db.$disconnect(); }
