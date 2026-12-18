"use client";

import { useState, type FormEvent } from "react";
import type { AppState } from "@/lib/types";
import { Icon } from "./ui";

interface Props {
  onClose: () => void;
  onCreated: (state: AppState) => void;
  onToast: (message: string) => void;
}

const EMPTY = {
  displayName: "",
  role: "",
  department: "",
  basicAed: "",
  housingAed: "",
  allowancesAed: "",
  deductionsAed: "0",
  iban: "",
  emiratesId: "",
  visaExpiry: "",
  contractEnd: "",
  email: "",
  bankName: "Sandbox Bank A",
};

type FormState = typeof EMPTY;

function Field({
  id,
  label,
  error,
  children,
  hint,
}: {
  id: string;
  label: string;
  error?: string;
  children: React.ReactNode;
  hint?: string;
}) {
  return (
    <div>
      <label htmlFor={id} className="label">
        {label}
      </label>
      <div className="mt-1">{children}</div>
      {hint && !error ? <p className="mt-1 text-[0.62rem] text-muted">{hint}</p> : null}
      {error ? <p className="mt-1 text-[0.65rem] font-semibold text-rust">{error}</p> : null}
    </div>
  );
}

export function AddEmployeeModal({ onClose, onCreated, onToast }: Props) {
  const [form, setForm] = useState<FormState>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const set = (key: keyof FormState) => (value: string) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setErrors({});
    try {
      const res = await fetch("/api/employees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          basicAed: Number(form.basicAed),
          housingAed: Number(form.housingAed),
          allowancesAed: Number(form.allowancesAed),
          deductionsAed: Number(form.deductionsAed),
        }),
      });
      const data = (await res.json()) as {
        state?: AppState;
        errors?: Record<string, string>;
        error?: string;
      };
      if (res.status === 400 && data.errors) {
        setErrors(data.errors);
        return;
      }
      if (!res.ok || !data.state) {
        onToast(data.error ?? "Could not add the employee");
        return;
      }
      onCreated(data.state);
      onToast(`${form.displayName || "Employee"} sealed into the enclave`);
      onClose();
    } catch {
      onToast("Could not add the employee");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-ink/45 p-4 backdrop-blur-sm sm:p-8"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-employee-title"
    >
      <div className="card my-4 w-full max-w-2xl overflow-hidden">
        <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div>
            <p className="eyebrow">Team</p>
            <h2 id="add-employee-title" className="display text-xl">
              Add employee
            </h2>
          </div>
          <button
            type="button"
            className="rounded-full border border-line p-1.5 text-muted transition hover:border-rust/40 hover:text-rust"
            onClick={onClose}
            aria-label="Close add employee form"
          >
            <Icon name="x" className="h-4 w-4" />
          </button>
        </div>

        <div className="mx-5 mt-4 flex items-start gap-2 rounded-xl border border-emerald/20 bg-mint/50 px-3 py-2.5">
          <Icon name="lock" className="mt-0.5 h-4 w-4 shrink-0 text-emerald" />
          <p className="text-[0.72rem] leading-snug text-emerald-deep">
            This form writes straight to the enclave. The AI never receives these values — only
            directory metadata and placeholder keys are returned.
          </p>
        </div>

        <form onSubmit={submit} className="grid gap-3 px-5 py-4 sm:grid-cols-2">
          <Field id="displayName" label="Full name" error={errors.displayName}>
            <input
              id="displayName"
              className={`input ${errors.displayName ? "input-error" : ""}`}
              value={form.displayName}
              onChange={(e) => set("displayName")(e.target.value)}
              autoComplete="off"
              required
            />
          </Field>
          <Field id="role" label="Role" error={errors.role}>
            <input
              id="role"
              className={`input ${errors.role ? "input-error" : ""}`}
              value={form.role}
              onChange={(e) => set("role")(e.target.value)}
              required
            />
          </Field>
          <Field id="department" label="Department" error={errors.department}>
            <input
              id="department"
              className={`input ${errors.department ? "input-error" : ""}`}
              value={form.department}
              onChange={(e) => set("department")(e.target.value)}
              required
            />
          </Field>
          <Field id="email" label="Work email" error={errors.email}>
            <input
              id="email"
              type="email"
              className={`input ${errors.email ? "input-error" : ""}`}
              value={form.email}
              onChange={(e) => set("email")(e.target.value)}
              placeholder="name@company.example"
              required
            />
          </Field>

          <Field id="basicAed" label="Basic salary (AED)" error={errors.basicAed}>
            <input
              id="basicAed"
              type="number"
              min="0"
              step="0.01"
              className={`input ${errors.basicAed ? "input-error" : ""}`}
              value={form.basicAed}
              onChange={(e) => set("basicAed")(e.target.value)}
              required
            />
          </Field>
          <Field id="housingAed" label="Housing allowance (AED)" error={errors.housingAed}>
            <input
              id="housingAed"
              type="number"
              min="0"
              step="0.01"
              className={`input ${errors.housingAed ? "input-error" : ""}`}
              value={form.housingAed}
              onChange={(e) => set("housingAed")(e.target.value)}
              required
            />
          </Field>
          <Field id="allowancesAed" label="Other allowances (AED)" error={errors.allowancesAed}>
            <input
              id="allowancesAed"
              type="number"
              min="0"
              step="0.01"
              className={`input ${errors.allowancesAed ? "input-error" : ""}`}
              value={form.allowancesAed}
              onChange={(e) => set("allowancesAed")(e.target.value)}
              required
            />
          </Field>
          <Field id="deductionsAed" label="Deductions (AED)" error={errors.deductionsAed}>
            <input
              id="deductionsAed"
              type="number"
              min="0"
              step="0.01"
              className={`input ${errors.deductionsAed ? "input-error" : ""}`}
              value={form.deductionsAed}
              onChange={(e) => set("deductionsAed")(e.target.value)}
            />
          </Field>

          <Field
            id="iban"
            label="IBAN"
            error={errors.iban}
            hint="AE followed by 21 digits. Sealed at rest."
          >
            <input
              id="iban"
              className={`input mono ${errors.iban ? "input-error" : ""}`}
              value={form.iban}
              onChange={(e) => set("iban")(e.target.value.toUpperCase())}
              placeholder="AE000000000000000000000"
              required
            />
          </Field>
          <Field
            id="emiratesId"
            label="Emirates ID"
            error={errors.emiratesId}
            hint="Format 784-0000-0000000-0"
          >
            <input
              id="emiratesId"
              className={`input mono ${errors.emiratesId ? "input-error" : ""}`}
              value={form.emiratesId}
              onChange={(e) => set("emiratesId")(e.target.value)}
              placeholder="784-0000-0000000-0"
              required
            />
          </Field>
          <Field id="visaExpiry" label="Visa expiry" error={errors.visaExpiry}>
            <input
              id="visaExpiry"
              type="date"
              className={`input ${errors.visaExpiry ? "input-error" : ""}`}
              value={form.visaExpiry}
              onChange={(e) => set("visaExpiry")(e.target.value)}
              required
            />
          </Field>
          <Field id="contractEnd" label="Contract end" error={errors.contractEnd}>
            <input
              id="contractEnd"
              type="date"
              className={`input ${errors.contractEnd ? "input-error" : ""}`}
              value={form.contractEnd}
              onChange={(e) => set("contractEnd")(e.target.value)}
              required
            />
          </Field>
          <Field id="bankName" label="Bank" error={errors.bankName}>
            <select
              id="bankName"
              className="input"
              value={form.bankName}
              onChange={(e) => set("bankName")(e.target.value)}
            >
              <option>Sandbox Bank A</option>
              <option>Sandbox Bank B</option>
              <option>Sandbox Bank C</option>
            </select>
          </Field>

          <div className="sm:col-span-2 mt-1 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
            <p className="text-[0.65rem] text-muted">
              Private fields are sealed with AES-256-GCM; the API returns only directory metadata.
            </p>
            <div className="flex gap-2">
              <button type="button" className="btn-ghost" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="btn-primary" disabled={submitting}>
                <Icon name="lock" className="h-4 w-4" />
                {submitting ? "Sealing…" : "Seal & add employee"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
