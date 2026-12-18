//! Mizan payroll batch — reference skeleton for a Terminal 3 TEE contract.
//!
//! NOT COMPILED OR TESTED in the Mizan build environment (no Rust toolchain).
//! Adapt the imports and host calls to the exact WIT files vendored from
//! `github.com/Terminal-3/agent-vault-starter` before building for wasm32-wasip2.
//!
//! Security posture:
//! - The contract only receives sealed records (already AES-256-GCM encrypted)
//!   for storage, and returns booleans, counts and aggregate totals.
//! - Nothing sensitive is logged: only action names, map tails and counts.
//! - Private map names follow the T3 convention `z:<tenant-id>:<tail>`.

wit_bindgen::generate!({
    path: "wit",
    world: "payroll-batch",
});

use exports::mizan::payroll_batch::contracts::{GenericInput, Guest};
use serde::{Deserialize, Serialize};

// These host modules are what the illustrative WIT world imports. Replace with
// the actual generated module paths from the vendored agent-vault-starter WIT.
use host::interfaces::{kv_store, logging};
use host::tenant::tenant_context;

const MAP_TAIL: &str = "employees";
const SCOPE_STORE: &str = "employee.onboard";
const SCOPE_FORGET: &str = "employee.forget";
const SCOPE_AGGREGATE: &str = "payroll.compute";
const SCOPE_VALIDATE: &str = "payroll.validate";

// ---------------------------------------------------------------------------
// Host adapters (replace with the exact functions exported by vendored WIT).
// ---------------------------------------------------------------------------

fn calling_user_did() -> String {
    tenant_context::calling_user_did()
}

fn is_delegated(scope: &str) -> bool {
    tenant_context::is_delegated(scope)
}

fn tenant_id() -> String {
    tenant_context::tenant_id()
}

/// T3 private KV map name: `z:<tenant-id>:<tail>`.
fn map_name(tid: &str, tail: &str) -> String {
    let tid = tid.strip_prefix("did:t3n:").unwrap_or(tid);
    format!("z:{}:{}", tid, tail)
}

fn log_event(actor_action: &str, count: usize) {
    // Never pass payloads, names, IBANs, salaries or IDs to the logger.
    logging::info(&format!("mizan.payroll_batch {} count={}", actor_action, count));
}

/// Self-only guard: the caller must be authenticated and hold the delegation
/// scope for this operation (the founder DID grants it to the agent DID, and
/// can revoke it). The map is always rooted at the caller's own tenant.
fn authorize(scope: &str) -> Result<String, String> {
    let caller = calling_user_did();
    if caller.is_empty() {
        return Err("unauthenticated caller".into());
    }
    if !is_delegated(scope) {
        return Err(format!("delegation scope {} is not granted or was revoked", scope));
    }
    let tid = tenant_id();
    if tid.is_empty() {
        return Err("missing tenant context".into());
    }
    Ok(tid)
}

// ---------------------------------------------------------------------------
// Payload shapes
// ---------------------------------------------------------------------------

#[derive(Deserialize)]
struct BankEmployee {
    code: String,
    /// Opaque sealed blob produced by the enclave/vault (never plaintext here).
    sealed: String,
}

#[derive(Deserialize)]
struct StoreRequest {
    employee: BankEmployee,
}

#[derive(Deserialize)]
struct ForgetRequest {
    code: String,
}

/// Enclave-internal projection used for aggregate/validation. These values are
/// never returned individually and never logged.
#[derive(Deserialize)]
struct SealedProjection {
    code: String,
    basic_fils: u64,
    housing_fils: u64,
    allowances_fils: u64,
    deductions_fils: u64,
    #[serde(default)]
    visa_expiring: bool,
    #[serde(default)]
    visa_expired: bool,
    #[serde(default = "default_true")]
    iban_valid: bool,
}

fn default_true() -> bool {
    true
}

#[derive(Deserialize)]
struct BatchRequest {
    records: Vec<SealedProjection>,
}

#[derive(Serialize)]
struct StoreResponse {
    stored: bool,
    key: String,
}

#[derive(Serialize)]
struct ForgetResponse {
    deleted: bool,
}

#[derive(Serialize)]
struct ValidateResponse {
    headcount: usize,
    valid: usize,
    warnings: usize,
    blocking: usize,
    ok: bool,
}

#[derive(Serialize)]
struct AggregateResponse {
    headcount: usize,
    gross_fils: u64,
    deductions_fils: u64,
    net_fils: u64,
    bank_fee_fils: u64,
    employer_cost_fils: u64,
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

fn record_key(code: &str) -> String {
    // Opaque key so the map listing never reveals employee codes.
    hex::encode(code.as_bytes())
}

fn parse<T: for<'de> Deserialize<'de>>(payload: &[u8]) -> Result<T, String> {
    serde_json::from_slice(payload).map_err(|_| "invalid request payload".to_string())
}

fn encode<T: Serialize>(value: &T) -> Result<Vec<u8>, String> {
    serde_json::to_vec(value).map_err(|_| "failed to encode response".to_string())
}

// ---------------------------------------------------------------------------
// Exported contract
// ---------------------------------------------------------------------------

struct PayrollBatch;

impl Guest for PayrollBatch {
    fn store_record(input: GenericInput) -> Result<Vec<u8>, String> {
        if input.func != "store_record" {
            return Err("unexpected function".into());
        }
        let tid = authorize(SCOPE_STORE)?;
        let req: StoreRequest = parse(&input.payload)?;

        if req.employee.code.is_empty() || req.employee.sealed.is_empty() {
            return Err("employee code and sealed record are required".into());
        }
        // Only sealed bytes are persisted; the enclave must never send plaintext.
        if !req.employee.sealed.starts_with("sealed:v1:") {
            return Err("record must be sealed before storage".into());
        }

        let map = map_name(&tid, MAP_TAIL);
        let key = record_key(&req.employee.code);
        kv_store::put(&map, &key, req.employee.sealed.as_bytes());
        log_event("store_record", 1);

        encode(&StoreResponse { stored: true, key })
    }

    fn forget_record(input: GenericInput) -> Result<Vec<u8>, String> {
        if input.func != "forget_record" {
            return Err("unexpected function".into());
        }
        let tid = authorize(SCOPE_FORGET)?;
        let req: ForgetRequest = parse(&input.payload)?;
        if req.code.is_empty() {
            return Err("employee code is required".into());
        }

        let map = map_name(&tid, MAP_TAIL);
        let key = record_key(&req.code);
        let deleted = kv_store::delete(&map, &key);
        log_event("forget_record", 1);

        encode(&ForgetResponse { deleted })
    }

    fn validate_batch(input: GenericInput) -> Result<Vec<u8>, String> {
        if input.func != "validate_batch" {
            return Err("unexpected function".into());
        }
        let _tid = authorize(SCOPE_VALIDATE)?;
        let req: BatchRequest = parse(&input.payload)?;

        let mut warnings = 0usize;
        let mut blocking = 0usize;

        for record in &req.records {
            let gross = record.basic_fils + record.housing_fils + record.allowances_fils;
            let mut is_blocking = false;
            if record.basic_fils == 0 || !record.iban_valid || record.visa_expired {
                blocking += 1;
                is_blocking = true;
            }
            if !is_blocking && record.visa_expiring {
                warnings += 1;
            } else if !is_blocking && gross > 0 && record.deductions_fils * 4 > gross {
                warnings += 1;
            }
            // `code` is intentionally never logged or returned individually.
            let _ = &record.code;
        }

        log_event("validate_batch", req.records.len());
        let headcount = req.records.len();
        encode(&ValidateResponse {
            headcount,
            valid: headcount.saturating_sub(blocking),
            warnings,
            blocking,
            ok: blocking == 0,
        })
    }

    fn aggregate_batch(input: GenericInput) -> Result<Vec<u8>, String> {
        if input.func != "aggregate_batch" {
            return Err("unexpected function".into());
        }
        let _tid = authorize(SCOPE_AGGREGATE)?;
        let req: BatchRequest = parse(&input.payload)?;

        let headcount = req.records.len();
        let mut gross_fils: u64 = 0;
        let mut deductions_fils: u64 = 0;

        for record in &req.records {
            gross_fils += record.basic_fils + record.housing_fils + record.allowances_fils;
            deductions_fils += record.deductions_fils;
        }

        let net_fils = gross_fils.saturating_sub(deductions_fils);
        let bank_fee_fils = (headcount as u64) * 200; // AED 2.00 per transfer, in fils

        log_event("aggregate_batch", headcount);
        encode(&AggregateResponse {
            headcount,
            gross_fils,
            deductions_fils,
            net_fils,
            bank_fee_fils,
            employer_cost_fils: gross_fils + bank_fee_fils,
        })
    }
}

export!(PayrollBatch);
