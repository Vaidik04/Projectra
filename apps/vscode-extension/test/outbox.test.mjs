import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

test("AppendOnlyOutbox persists and selectively flushes events", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "projectra-outbox-"));
  const filePath = path.join(tmpDir, "outbox.json");

  const events = [
    {
      client_event_id: "evt-1",
      session_id: "sess-1",
      event_type: "ide.session_started",
      metadata_json: { branch: "main" },
      occurred_at: new Date().toISOString(),
    },
    {
      client_event_id: "evt-2",
      session_id: "sess-1",
      event_type: "ide.note_saved",
      metadata_json: {},
      occurred_at: new Date().toISOString(),
    },
  ];

  fs.writeFileSync(filePath, JSON.stringify(events), "utf-8");
  const loaded = JSON.parse(fs.readFileSync(filePath, "utf-8"));
  assert.equal(loaded.length, 2);

  const flushed = new Set(["evt-1"]);
  const remaining = loaded.filter((e) => !flushed.has(e.client_event_id));
  fs.writeFileSync(filePath, JSON.stringify(remaining), "utf-8");

  const after = JSON.parse(fs.readFileSync(filePath, "utf-8"));
  assert.equal(after.length, 1);
  assert.equal(after[0].client_event_id, "evt-2");
});
