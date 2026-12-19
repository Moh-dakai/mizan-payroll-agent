# Mizan TEE contracts (`payroll_batch@0.1.0`)

> **Live status (2026-12-19):** the deployed app calls a registered `payroll_batch@0.1.0` TEE
> contract on **T3 testnet** (`store-record`, `validate-batch`, `aggregate-batch`), verified via
> the agent audit trail and metered T3N credits (see the README live verification section). This
> folder holds the Rust/WIT source for that contract (`payroll-batch/`). It was compiled outside
> the original workspace (no Rust toolchain was available there), so the exact binary cannot be
> rebuilt from this repo alone; follow the build steps below with the vendored
> [`Terminal-3/agent-vault-starter`](https://github.com/Terminal-3/agent-vault-starter) WIT world.
> Offline mock mode still runs the same semantics in `src/lib/enclave.ts`.

## How a real T3 TEE contract is built and published

1. **Write the contract in Rust** targeting WASI Preview 2 components (`wasm32-wasip2`). Host
   interfaces (tenant context, logging, private KV store, and — if outbound calls are needed —
   the outbound HTTP / allowlist interface) are imported through a WIT world.
2. **Vendor the WIT world from `agent-vault-starter`.** The starter defines the canonical world
   with `host:tenant/tenant-context`, `host:interfaces/logging` and the private KV store.
   `payroll-batch/wit/world.wit` here is an illustrative copy; replace the package names and
   function signatures with the exact vendored files.
3. **Build the component:**

   ```bash
   rustup target add wasm32-wasip2
   cargo build --release --target wasm32-wasip2
   ```

   The output is `target/wasm32-wasip2/release/mizan_payroll_batch.wasm`.
4. **Register and publish it with the tenant contracts namespace** through the SDK
   (`T3nClient` on an authenticated session, tenant contracts namespace `register` / `publish`),
   then optionally publish a descriptor so the agent can discover its functions.
5. **Allowlist outbound hosts** on the tenant so the enclave may only call the sandbox bank / WPS
   / notification endpoints. Any outbound payload can use **placeholders** such as
   `{{EMP-001.iban}}`; the enclave resolves them at call time, so the agent never holds the value.
6. **Grant scoped, revocable member delegations** from the founder DID to the agent DID for
   `employee.onboard`, `payroll.validate`, `payroll.compute`, `payroll.execute` and
   `payslips.dispatch`, and execute through `executeAndDecode`.
7. **Credits are metered** by the network per call. Mizan's offline audit trail records the same
   actions with simulated credits so the product flow and cost model are visible without keys.

## `payroll-batch/` skeleton

- `Cargo.toml` — `cdylib` + `lib`, `wit-bindgen` 0.49 (macros + realloc), `serde`,
  `serde_json`, `hex`; release profile optimised for size (`opt-level = "s"`, LTO, strip,
  `panic = "abort"`).
- `wit/world.wit` — illustrative world importing tenant context, logging and KV store, exporting
  the `contracts` interface with a generic input record and `store-record`, `forget-record`,
  `aggregate-batch`, `validate-batch`.
- `src/lib.rs` — generated bindings plus storage/aggregate skeleton. Map names follow the T3
  private-map convention `z:<tenant-id>:<tail>`; writes are authorised against the calling DID and
  delegation scope; return values carry only counts, booleans and aggregate totals — never raw
  employee fields, and nothing sensitive is ever logged.

## Extending for outbound bank / WPS calls

The skeleton only covers the sealed vault and aggregate operations. Real payouts need the
outbound-call host interface and the host allowlist from the starter/docs. Add an import for that
interface to `world.wit`, build the transfer payload with placeholders, and let the host resolve
them from enclave-private state. The mock implementation of these calls lives in
`src/lib/enclave.ts` (`approvePayroll`, `createOffCycle`).
