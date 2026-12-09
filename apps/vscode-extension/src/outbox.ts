import * as fs from "node:fs";
import * as path from "node:path";

export interface OutboxEvent {
  client_event_id: string;
  session_id: string;
  event_type: string;
  metadata_json: Record<string, unknown>;
  occurred_at: string;
}

/**
 * Append-only local outbox so IDE events survive offline periods without duplicates.
 */
export class AppendOnlyOutbox {
  private readonly filePath: string;

  constructor(storageDir: string) {
    fs.mkdirSync(storageDir, { recursive: true });
    this.filePath = path.join(storageDir, "outbox.json");
  }

  readPending(): OutboxEvent[] {
    if (!fs.existsSync(this.filePath)) return [];
    try {
      const raw = fs.readFileSync(this.filePath, "utf-8");
      return JSON.parse(raw) as OutboxEvent[];
    } catch {
      return [];
    }
  }

  enqueue(event: OutboxEvent): void {
    const current = this.readPending();
    current.push(event);
    fs.writeFileSync(this.filePath, JSON.stringify(current, null, 2), "utf-8");
  }

  markFlushed(flushedIds: Set<string>): void {
    const remaining = this.readPending().filter((ev) => !flushedIds.has(ev.client_event_id));
    fs.writeFileSync(this.filePath, JSON.stringify(remaining, null, 2), "utf-8");
  }
}
