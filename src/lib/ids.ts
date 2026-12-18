import { createHash, randomBytes } from "node:crypto";

export function didFor(kind: string, code: string): string {
  const digest = createHash("sha256").update(`${kind}:${code}`).digest("hex");
  return "did:t3n:z" + digest.slice(0, 40);
}

export function ref(prefix: string, bytes = 4): string {
  return prefix + randomBytes(bytes).toString("hex");
}

export function placeholdersFor(code: string): string[] {
  return [".iban", ".salary", ".emirates_id", ".visa", ".contract", ".email"].map(
    (suffix) => `{{${code}${suffix}}}`,
  );
}
