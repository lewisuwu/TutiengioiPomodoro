import test from "node:test";
import assert from "node:assert/strict";
import { revisionOf, validProfile } from "../src/lib/gpaPersistence";
import type { UitGpaProfile } from "../src/lib/uitGpaEngine";

const profile: UitGpaProfile = {
  targetGpa4: 3.8, activeSemester: "HK1", courses: [{
    id:"1", name:"Giải tích", courseCode:"MA006", semester:"HK1", credits:4,
    weights:{qt:0,gk:0,th:0,da:0,ck:0}, scores:{qt:0,gk:10,th:null,da:null,ck:null},
    status:"pending", locked:false,
  }],
};

test("SAVE-01 distinguish missing, legacy and explicitly versioned transcripts", () => {
  assert.equal(revisionOf(), null);
  assert.equal(revisionOf(profile), "legacy");
  assert.equal(revisionOf({...profile, updatedAt:"t"}), "t");
  assert.equal(revisionOf({...profile, updatedAt:"t", revision:"u"}), "u");
});
test("SAVE-02 reject malformed grade data and unsupported recognition", () => {
  assert.ok(validProfile(profile));
  const row = profile.courses[0];
  assert.ok(!validProfile({...profile, courses:[row,row]}));
  for (const value of [-1,NaN,Infinity,10.1]) {
    assert.ok(!validProfile({...profile,courses:[{...row, scores:{...row.scores, qt:value}}]}));
  }
  assert.ok(!validProfile({...profile, courses:[{...row, recognizedCredits:5}]}));
  const partial = {...row, recognizedCredits:2, recognitionConfirmed:true};
  assert.ok(!validProfile({...profile, courses:[partial]}));
  assert.ok(validProfile({...profile, courses:[{...partial, recognitionEvidence:"fixture"}]}));
});
