import { buildAppState } from "@/lib/appstate";
import { createEmployee } from "@/lib/enclave";
import { loadDb, saveDb } from "@/lib/store";
import type { NewEmployeeInput } from "@/lib/types";

function str(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function num(value: unknown): number {
  if (typeof value === "number") return value;
  if (typeof value === "string" && value.trim() !== "") return Number(value);
  return Number.NaN;
}

function toFils(value: unknown): number {
  const aed = num(value);
  return Number.isFinite(aed) ? Math.round(aed * 100) : Number.NaN;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;

    const input: NewEmployeeInput = {
      displayName: str(body.displayName),
      role: str(body.role),
      department: str(body.department),
      startDate: str(body.startDate) || undefined,
      fullName: str(body.fullName) || undefined,
      iban: str(body.iban).toUpperCase(),
      emiratesId: str(body.emiratesId),
      basicFils: toFils(body.basicAed),
      housingFils: toFils(body.housingAed),
      allowancesFils: toFils(body.allowancesAed),
      deductionsFils: toFils(body.deductionsAed),
      visaExpiry: str(body.visaExpiry),
      contractEnd: str(body.contractEnd),
      email: str(body.email),
      bankName: str(body.bankName) || "Sandbox Bank A",
    };

    const db = await loadDb();
    const result = await createEmployee(db, input);
    if (!result.ok || !result.employee) {
      return Response.json({ errors: result.errors ?? {} }, { status: 400 });
    }

    await saveDb(db);
    return Response.json(
      { employee: result.employee, state: await buildAppState(db) },
      { status: 201 },
    );
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Unknown error";
    return Response.json({ error: detail }, { status: 500 });
  }
}
