import { promises as fs } from "node:fs";
import path from "node:path";
import { getVaultKey } from "./crypto";
import { getDataDir } from "./data-dir";
import { seedDb } from "./seed";
import type { Db } from "./types";

const DATA_DIR = getDataDir();
const DB_FILE = path.join(DATA_DIR, "mizan.json");

let writeChain: Promise<void> = Promise.resolve();

function isDb(value: unknown): value is Db {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.org === "object" &&
    Array.isArray(candidate.employees) &&
    Array.isArray(candidate.payrollRuns) &&
    Array.isArray(candidate.audit) &&
    Array.isArray(candidate.delegations) &&
    Array.isArray(candidate.chat) &&
    typeof candidate.counters === "object"
  );
}

export async function loadDb(): Promise<Db> {
  await getVaultKey();
  try {
    const raw = await fs.readFile(DB_FILE, "utf8");
    const parsed: unknown = JSON.parse(raw);
    if (isDb(parsed)) return parsed;
  } catch {
    // Missing or unreadable database — fall through and seed a fresh one.
  }
  const db = await seedDb();
  await saveDb(db);
  return db;
}

export async function saveDb(db: Db): Promise<void> {
  const write = writeChain.then(async () => {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const tmp = `${DB_FILE}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(db, null, 2), { mode: 0o600 });
    await fs.rename(tmp, DB_FILE);
  });
  writeChain = write.catch(() => undefined);
  await write;
}

export function resetDbCache(): void {
  writeChain = Promise.resolve();
}
