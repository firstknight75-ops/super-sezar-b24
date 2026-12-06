import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { startTestServer } from "./account-fixtures.mjs";

const row = (id, city, zone, stage = "proposed") => [
  id,                                      // id
  "عنوان",                                  // title
  city,                                     // city
  zone,                                     // zone
  "الصنف",                                  // product
  "sales",                                  // topic
  "2026-01-01",                             // opened
  stage,                                    // stage
  1,                                        // version
  0, 0, 0, 0,                               // baseline,actual,previousActual,margin
  "amber",                                  // severity
  "خطة",                                    // plan
  "بديل",                                   // alternative
  0, 0,                                     // budget,expected
  1,                                        // duration
  "SUBJ-X",                                 // subjectId
];

test("C3: identity (topic,subjectId,city,zone) keeps branches separate and rejects duplicates", async () => {
  const folder = await mkdtemp(join(tmpdir(), "sezar-locid-"));
  const cycle = join(folder, "cycle.sqlite");
  const server = await startTestServer(folder, cycle, false, {});
  await fetch(server.base + "/api/health");
  await server.close();
  const d = new DatabaseSync(cycle);
  d.exec("PRAGMA wal_checkpoint(TRUNCATE)");
  try {
    // (1) PRAGMA proof: index has the new shape
    const idx = d.prepare("SELECT sql FROM sqlite_master WHERE type='index' AND name='active_subject'").get();
    assert.ok(idx, "active_subject index must exist");
    assert.match(idx.sql, /topic,subjectId,city,zone/, "index must include city and zone");
    assert.match(idx.sql, /WHERE subjectId IS NOT NULL/, "index must stay partial");

    const info = d.prepare("PRAGMA index_info(active_subject)").all().map(r => r.name);
    assert.deepEqual(info, ["topic", "subjectId", "city", "zone"]);

    // (2) two active cases with same (topic,subjectId) but different city/zone coexist
    d.prepare(`INSERT INTO cases(id,title,city,zone,product,topic,opened,stage,version,baseline,actual,previousActual,margin,severity,plan,alternative,budget,expected,duration,subjectId)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(...row("C-A", "البصرة", "المركز"));
    d.prepare(`INSERT INTO cases(id,title,city,zone,product,topic,opened,stage,version,baseline,actual,previousActual,margin,severity,plan,alternative,budget,expected,duration,subjectId)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(...row("C-B", "بغداد", "الكرادة"));
    const active = d.prepare("SELECT id,city,zone FROM cases WHERE topic='sales' AND subjectId='SUBJ-X' AND stage NOT IN ('closed','rejected')").all();
    assert.equal(active.length, 2, "two branches must stay separate, not merged");
    assert.deepEqual(active.map(r => r.city).sort(), ["البصرة", "بغداد"]);

    // (3) duplicate active case with identical (topic,subjectId,city,zone) is rejected at DB level
    assert.throws(() => {
      d.prepare(`INSERT INTO cases(id,title,city,zone,product,topic,opened,stage,version,baseline,actual,previousActual,margin,severity,plan,alternative,budget,expected,duration,subjectId)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(...row("C-C", "البصرة", "المركز"));
    }, /UNIQUE/);

    // (4) a closed case with same identity is allowed (partial index excludes closed)
    d.prepare(`INSERT INTO cases(id,title,city,zone,product,topic,opened,stage,version,baseline,actual,previousActual,margin,severity,plan,alternative,budget,expected,duration,subjectId)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(...row("C-D", "البصرة", "المركز", "closed"));
    const all = d.prepare("SELECT COUNT(*) n FROM cases WHERE topic='sales' AND subjectId='SUBJ-X'").get().n;
    assert.equal(all, 3); // C-A, C-B, C-D (C-C rejected by unique index)
  } finally {
    d.close();
    await rm(folder, { recursive: true, force: true });
  }
});
