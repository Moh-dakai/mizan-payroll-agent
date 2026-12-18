//! Mizan payroll batch — Terminal 3 TEE contract (`wasm32-wasip2`).
//!
//! Security posture:
//! - Only AES-256-GCM sealed employee blobs are stored in `z:<tid>:employees`.
//! - Validation and aggregation return booleans, counts, and aggregate totals only.
//! - Nothing sensitive is logged: only operation names and counts.

extern crate alloc;

pub mod logic {
    use serde::{Deserialize, Serialize};

    #[derive(Deserialize)]
    pub struct BankEmployee {
        pub code: String,
        /// Opaque sealed blob produced by the enclave/vault (never plaintext here).
        pub sealed: String,
    }

    #[derive(Deserialize)]
    pub struct StoreRequest {
        pub employee: BankEmployee,
    }

    #[derive(Deserialize)]
    pub struct ForgetRequest {
        pub code: String,
    }

    #[derive(Deserialize)]
    pub struct SealedProjection {
        pub code: String,
        pub basic_fils: u64,
        pub housing_fils: u64,
        pub allowances_fils: u64,
        pub deductions_fils: u64,
        #[serde(default)]
        pub visa_expiring: bool,
        #[serde(default)]
        pub visa_expired: bool,
        #[serde(default = "default_true")]
        pub iban_valid: bool,
    }

    fn default_true() -> bool {
        true
    }

    #[derive(Deserialize)]
    pub struct BatchRequest {
        pub records: Vec<SealedProjection>,
    }

    #[derive(Serialize)]
    pub struct StoreResponse {
        pub stored: bool,
        pub key: String,
    }

    #[derive(Serialize)]
    pub struct ForgetResponse {
        pub deleted: bool,
    }

    #[derive(Serialize)]
    pub struct ValidateResponse {
        pub headcount: usize,
        pub valid: usize,
        pub warnings: usize,
        pub blocking: usize,
        pub ok: bool,
    }

    #[derive(Serialize)]
    pub struct AggregateResponse {
        pub headcount: usize,
        pub gross_fils: u64,
        pub deductions_fils: u64,
        pub net_fils: u64,
        pub bank_fee_fils: u64,
        pub employer_cost_fils: u64,
    }

    pub fn record_key(code: &str) -> String {
        hex::encode(code.as_bytes())
    }

    pub fn evaluate_validate(req: &BatchRequest) -> ValidateResponse {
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
            let _ = &record.code;
        }

        let headcount = req.records.len();
        ValidateResponse {
            headcount,
            valid: headcount.saturating_sub(blocking),
            warnings,
            blocking,
            ok: blocking == 0,
        }
    }

    pub fn evaluate_aggregate(req: &BatchRequest) -> AggregateResponse {
        let headcount = req.records.len();
        let mut gross_fils: u64 = 0;
        let mut deductions_fils: u64 = 0;

        for record in &req.records {
            gross_fils += record.basic_fils + record.housing_fils + record.allowances_fils;
            deductions_fils += record.deductions_fils;
        }

        let net_fils = gross_fils.saturating_sub(deductions_fils);
        let bank_fee_fils = (headcount as u64) * 200; // AED 2.00 per transfer, in fils

        AggregateResponse {
            headcount,
            gross_fils,
            deductions_fils,
            net_fils,
            bank_fee_fils,
            employer_cost_fils: gross_fils + bank_fee_fils,
        }
    }
}

#[cfg(target_arch = "wasm32")]
mod guest {
    use alloc::format;
    use alloc::string::{String, ToString};
    use alloc::vec::Vec;
    use serde::{Deserialize, Serialize};

    use super::logic::{
        self, BatchRequest, ForgetRequest, ForgetResponse, StoreRequest, StoreResponse,
    };

    wit_bindgen::generate!({
        world: "payroll-batch",
        path: "wit",
        generate_all,
    });

    use exports::mizan::payroll_batch::contracts::{GenericInput, Guest};
    use host::interfaces::{kv_store, logging};
    use host::tenant::tenant_context;

    const MAP_TAIL: &str = "employees";

    fn map_name() -> String {
        format!("z:{}:{}", hex::encode(tenant_context::tenant_did()), MAP_TAIL)
    }

    fn authorize(func_name: &str) -> Result<(), String> {
        if tenant_context::calling_user_did().is_none() {
            return Err("unauthenticated caller".into());
        }
        if tenant_context::is_delegated() {
            let allowed = tenant_context::delegated_functions();
            if !allowed.iter().any(|f| f == "*" || f == func_name) {
                return Err(format!("function {} is not delegated", func_name));
            }
        }
        Ok(())
    }

    fn input_bytes(req: &GenericInput) -> Result<&[u8], String> {
        req.input
            .as_deref()
            .ok_or_else(|| "missing input".to_string())
    }

    fn parse<T: for<'de> Deserialize<'de>>(payload: &[u8]) -> Result<T, String> {
        serde_json::from_slice(payload).map_err(|_| "invalid request payload".to_string())
    }

    fn encode<T: Serialize>(value: &T) -> Result<Vec<u8>, String> {
        serde_json::to_vec(value).map_err(|_| "failed to encode response".to_string())
    }

    struct PayrollBatch;

    impl Guest for PayrollBatch {
        fn store_record(req: GenericInput) -> Result<Vec<u8>, String> {
            authorize("store-record")?;
            let parsed: StoreRequest = parse(input_bytes(&req)?)?;
            if parsed.employee.code.is_empty() || parsed.employee.sealed.is_empty() {
                return Err("employee code and sealed record are required".into());
            }
            if !parsed.employee.sealed.starts_with("sealed:v1:") {
                return Err("record must be sealed before storage".into());
            }

            let map = map_name();
            let key = logic::record_key(&parsed.employee.code);
            kv_store::put(&map, key.as_bytes(), parsed.employee.sealed.as_bytes())?;
            let _ = logging::info("mizan.payroll_batch store_record count=1");

            encode(&StoreResponse { stored: true, key })
        }

        fn forget_record(req: GenericInput) -> Result<Vec<u8>, String> {
            authorize("forget-record")?;
            let parsed: ForgetRequest = parse(input_bytes(&req)?)?;
            if parsed.code.is_empty() {
                return Err("employee code is required".into());
            }

            let map = map_name();
            let key = logic::record_key(&parsed.code);
            let deleted = kv_store::delete(&map, key.as_bytes())?;
            let _ = logging::info("mizan.payroll_batch forget_record count=1");

            encode(&ForgetResponse { deleted })
        }

        fn validate_batch(req: GenericInput) -> Result<Vec<u8>, String> {
            authorize("validate-batch")?;
            let parsed: BatchRequest = parse(input_bytes(&req)?)?;
            let res = logic::evaluate_validate(&parsed);
            let _ = logging::info(&format!(
                "mizan.payroll_batch validate_batch count={}",
                res.headcount
            ));
            encode(&res)
        }

        fn aggregate_batch(req: GenericInput) -> Result<Vec<u8>, String> {
            authorize("aggregate-batch")?;
            let parsed: BatchRequest = parse(input_bytes(&req)?)?;
            let res = logic::evaluate_aggregate(&parsed);
            let _ = logging::info(&format!(
                "mizan.payroll_batch aggregate_batch count={}",
                res.headcount
            ));
            encode(&res)
        }
    }

    export!(PayrollBatch);
}
