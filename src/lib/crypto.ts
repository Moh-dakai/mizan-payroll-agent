import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { getDataDir } from "./data-dir";

const KEY_FILE = path.join(getDataDir(), "vault.key");

let cachedKey: Buffer | null = null;

async function readKeyFile(): Promise<Buffer | null> {
  try {
    const raw = await fs.readFile(KEY_FILE, "utf8");
    const buf = Buffer.from(raw.trim(), "base64");
    if (buf.length === 32) return buf;
    return null;
  } catch {
    return null;
  }
}

export async function getVaultKey(): Promise<Buffer> {
  if (cachedKey) return cachedKey;

  const envKey = process.env.MIZAN_VAULT_KEY;
  if (envKey) {
    const buf = Buffer.from(envKey, "base64");
    if (buf.length !== 32) {
      throw new Error("MIZAN_VAULT_KEY must be a base64-encoded 32-byte key");
    }
    cachedKey = buf;
    return buf;
  }

  const existing = await readKeyFile();
  if (existing) {
    cachedKey = existing;
    return existing;
  }

  await fs.mkdir(path.dirname(KEY_FILE), { recursive: true });
  const generated = randomBytes(32);
  await fs.writeFile(KEY_FILE, generated.toString("base64") + "\n", {
    mode: 0o600,
  });
  cachedKey = generated;
  return generated;
}

export async function seal(value: unknown): Promise<string> {
  const key = await getVaultKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const plaintext = Buffer.from(JSON.stringify(value), "utf8");
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return "sealed:v1:" + Buffer.concat([iv, tag, ciphertext]).toString("base64");
}

export async function open<T>(sealed: string): Promise<T> {
  if (!sealed.startsWith("sealed:v1:")) {
    throw new Error("Unsupported sealed record format");
  }
  const key = await getVaultKey();
  const blob = Buffer.from(sealed.slice("sealed:v1:".length), "base64");
  const iv = blob.subarray(0, 12);
  const tag = blob.subarray(12, 28);
  const ciphertext = blob.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  const plaintext = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]);
  return JSON.parse(plaintext.toString("utf8")) as T;
}
