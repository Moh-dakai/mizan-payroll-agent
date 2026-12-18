import os from "node:os";
import path from "node:path";

/**
 * Resolve the writable directory for Mizan's encrypted store and vault key.
 * Uses `MIZAN_DATA_DIR` if set, `/tmp/mizan-data` on Vercel serverless
 * (where `process.cwd()` is read-only), and `./data` elsewhere.
 */
export function getDataDir(): string {
  if (process.env.MIZAN_DATA_DIR) {
    return process.env.MIZAN_DATA_DIR;
  }
  if (process.env.VERCEL) {
    return path.join(os.tmpdir(), "mizan-data");
  }
  return path.join(process.cwd(), "data");
}
