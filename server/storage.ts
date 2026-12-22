import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';

// Store server data outside the Vite project and public directories.
const dir = process.env.STORYFRAME_DATA_DIR || join(homedir(), '.storyframe');
mkdirSync(dir, { recursive: true, mode: 0o700 });
const db = new DatabaseSync(join(dir, 'studio.sqlite'));
db.exec('CREATE TABLE IF NOT EXISTS state (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
const read = db.prepare('SELECT value FROM state WHERE key = ?');
const write = db.prepare('INSERT OR REPLACE INTO state VALUES (?, ?)');

export function loadState<T>(key: string, fallback: T): T {
  const row = read.get(key);
  return row ? JSON.parse(String(row.value)) : fallback;
}

export function saveState(key: string, value: unknown): void {
  write.run(key, JSON.stringify(value));
}
