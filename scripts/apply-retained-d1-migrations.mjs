import {d1TransportSql} from './payments/d1-sql-transport.mjs';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {verifyP5MigrationLayout,p5SchemaNames} from './payments/p5-migration-layout.mjs';
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

const database = "ca-progress-v2-phase4-shadow";
// Historical certification window retained verbatim: BETWEEN '0012' AND '0048'.
const config = "wrangler.jsonc";
const migrations = [
  ["0012", "d1/migrations/0012_product_phase0_autofetch_contracts.sql"],
  ["0013", "d1/migrations/0013_product_phase2_onboarding_experience.sql"],
  ["0014", "d1/migrations/0014_product_phase3_study_sessions_reflection.sql"],
  ["0015", "d1/migrations/0015_product_phase4_progress_test_integration.sql"],
  ["0016", "d1/migrations/0016_product_phase5_test_archive.sql"],
  ["0017", "d1/migrations/0017_product_phase6_revision_notes.sql"],
  ["0018", "d1/migrations/0018_product_phase7_community_verification.sql"],
  ["0019", "d1/migrations/0019_product_phase8_planning_notifications.sql"],
  ["0020", "d1/migrations/0020_product_phase10_study_profiles.sql"],
  ["0021", "d1/migrations/0021_product_phase11_study_buddy.sql"],
  ["0022", "d1/migrations/0022_product_phase12_gamification.sql"],
  ["0023", "d1/migrations/0023_product_phase13_leaderboards_rewards_referrals.sql"],
  ["0024", "d1/migrations/0024_icai_source_bootstrap.sql"],
  ["0025", "d1/migrations/0025_icai_review_audit.sql"],
  ["0026", "d1/migrations/0026_icai_sync_recovery.sql"],
  ["0027", "d1/migrations/0027_admin_phase1_security.sql"],
  ["0028", "d1/migrations/0028_icai_sync_continuation.sql"],
  ["0029", "d1/migrations/0029_icai_bootstrap_window.sql"],
  ["0030", "d1/migrations/0030_icai_phase1_current_sources.sql"],
  ["0031", "d1/migrations/0031_icai_phase1_exact_source_scope.sql"],
  ["0032", "d1/migrations/0032_icai_resource_mapping_integrity.sql"],
  ["0033", "d1/migrations/0033_icai_phase2_incremental_watermarks.sql"],
  ["0034", "d1/migrations/0034_icai_phase2a_source_stability.sql"],
  ["0035", "d1/migrations/0035_icai_phase2b_source_cursor.sql"],
  ["0036", "d1/migrations/0036_icai_phase2c_future_state.sql"],
  ["0037", "d1/migrations/0037_icai_phase3b_operator_controls.sql"],
  ["0038", "d1/migrations/0038_icai_phase3ef_item_isolation.sql"],
  ["0039", "d1/migrations/0039_product_consistency_phase1_academic_model.sql"],
  ["0040", "d1/migrations/0040_product_consistency_phase6_offline.sql"],
  ["0041", "d1/migrations/0041_icai_live_exam_schedules.sql"],
  ["0042", "d1/migrations/0042_admin_exam_date_estimates.sql"],
  ["0043", "d1/migrations/0043_exam_date_estimate_windows.sql"],
  ["0044", "d1/migrations/0044_product_consistency_phase7_guest_migration.sql"],
  ["0045", "d1/migrations/0045_product_consistency_phase8_admin_control.sql"],
  ["0046", "d1/migrations/0046_product_consistency_phase9_granular_entitlements.sql"],
  ["0047", "d1/migrations/0047_product_consistency_phase10_scanner.sql"],
  ["0048", "d1/migrations/0048_chapter_workspace_controls.sql"],
  ["0049", "d1/migrations/0049_refinement_phase1_admin_subscription_access.sql"],
  ["0050", "d1/migrations/0050_refinement_phase2_commercial_policy.sql"],
  ["0051", "d1/migrations/0051_refinement_phase3_razorpay_subscriptions.sql"],
  ["0052", "d1/migrations/0052_refinement_phase4_billing_operations_campaigns.sql"],
  ["0053", "d1/migrations/0053_refinement_phase2_live_pricing_repair.sql"],
  ["0054", "d1/migrations/0054_refinement_phase2_checkout_enablement_repair.sql"],
  ["0055", "d1/migrations/0055_billing_subscription_offer_normalization.sql"],
  ["0056", "d1/migrations/0056_razorpay_reviewer_access.sql"],
  ["0057", "d1/migrations/0057_razorpay_reviewer_password_rotation.sql"],
  ["0058", "d1/migrations/0058_remove_temporary_reviewer_access.sql"],
  ["0059", "d1/migrations/0059_mobile_phase3_session_devices.sql"],
  ["0060", "d1/migrations/0060_mobile_phase7_feature_tour.sql"],
  ["0061", "d1/migrations/0061_mobile_phase9_web_push.sql"],
  ["0062", "d1/migrations/0062_mobile_phase11_account_deletion.sql"],
  ["0063", "d1/migrations/0063_mobile_phase12_release_operations.sql"],
  ["0064", "d1/migrations/0064_mobile_phase15_native_auth.sql"],
  ["0065", "d1/migrations/0065_mobile_phase17_sync.sql"],
  ["0066", "d1/migrations/0066_mobile_phase19_community.sql"],
  ["0067", "d1/migrations/0067_mobile_phase20_native_push.sql"],
  ["0068", "d1/migrations/0068_username_password_accounts.sql"],
  ["0069", "d1/migrations/0069_auth_phase1_account_usernames.sql"],
  ["0070", "d1/migrations/0070_payment_system_p2_checkout.sql"],
  ["0071", "d1/migrations/0071_payment_system_p3_renewals.sql"],
  ["0072", "d1/migrations/0072_payment_system_p4_convergence.sql"],
  ["0073", "d1/migrations/0073_payment_system_p5_recovery.sql"],
  ["0074", "d1/migrations/0074_plan_service_allocation.sql"],
  ["0075", "d1/migrations/0075_subscription_lifecycle_rules.sql"],
  ["0076", "d1/migrations/0076_immediate_upgrade_checkout.sql"],
  ["0077", "d1/migrations/0077_direct_pro_intro.sql"],
  ["0078", "d1/migrations/0078_basic_first_month.sql"],
  ["0079", "d1/migrations/0079_single_mandate_offers.sql"],
  ["0080", "d1/migrations/0080_basic_live_single_mandate.sql"],
  ["0081", "d1/migrations/0081_pro_live_single_mandate_fallback.sql"],
  ["0082", "d1/migrations/0082_single_checkout_switches.sql"],
  ["0083", "d1/migrations/0083_admin_plan_display_names.sql"],
  ["0084", "d1/migrations/0084_checkout_retry_groups.sql"],
  ["0085", "d1/migrations/0085_student_introductory_history.sql"],
  ["0086", "d1/migrations/0086_annual_autopay_drafts.sql"],
  ["0087", "d1/migrations/0087_commercial_policy_transitions.sql"],
  ["0088", "d1/migrations/0088_owner_renewal_recovery.sql"],
  ["0089", "d1/migrations/0089_owner_plan_switches.sql"],
  ["0090", "d1/migrations/0090_owner_storage_cleanup.sql"],
  ["0091", "d1/migrations/0091_recurring_gift_memberships.sql"],
  ["0092", "d1/migrations/0092_ranker_first_month_offer.sql"],
  ["0093", "d1/migrations/0093_provider_password_recovery.sql"],
  ["0094", "d1/migrations/0094_onboarding_setup_v2.sql"],
  ["0095", "d1/migrations/0095_resource_workspace.sql"],
  ["0096", "d1/migrations/0096_resource_workspace_lifecycle.sql"],
  ["0097", "d1/migrations/0097_resource_transfers_previews.sql"],
  ["0098", "d1/migrations/0098_resource_transfer_part_receipts.sql"],
  ["0099", "d1/migrations/0099_curated_resource_library.sql"],
  ["0100", "d1/migrations/0100_question_bank.sql"],
  ["0101", "d1/migrations/0101_test_centre.sql"],
  ["0102", "d1/migrations/0102_centre_self_evaluation.sql"],
  ["0103", "d1/migrations/0103_centre_expert_review.sql"],
  ["0104", "d1/migrations/0104_centre_ai_evaluation.sql"],
  ["0105", "d1/migrations/0105_centre_revision.sql"],
  ["0106", "d1/migrations/0106_centre_live_mocks.sql"],
  ["0107", "d1/migrations/0107_curated_archive_controls.sql"],
  ["0108", "d1/migrations/0108_resource_ai_usage.sql"],
  ["0109", "d1/migrations/0109_academic_repository_foundation.sql"],
  ["0110", "d1/migrations/0110_document_repository.sql"],
  ["0111", "d1/migrations/0111_ingestion_review.sql"],
  ["0112", "d1/migrations/0112_universal_question_bank.sql"],
  ["0113", "d1/migrations/0113_academic_taxonomy_seed.sql"],
  ["0114", "d1/migrations/0114_question_intelligence.sql"],
  ["0115", "d1/migrations/0115_syllabus_applicability.sql"],
  ["0116", "d1/migrations/0116_student_activity.sql"],
  ["0117", "d1/migrations/0117_answer_repository.sql"],
  ["0118", "d1/migrations/0118_practice_selection.sql"],
  ["0119", "d1/migrations/0119_practice_player.sql"],
  ["0120", "d1/migrations/0120_practice_self_assessment.sql"],
  ["0121", "d1/migrations/0121_practice_mistake_evidence.sql"],
  ["0122", "d1/migrations/0122_strict_exam_integrity.sql"],
  ["0123", "d1/migrations/0123_exam_answer_pages.sql"],
  ["0124", "d1/migrations/0124_exam_result_revisions.sql"],
  ["0125", "d1/migrations/0125_live_exam_events.sql"],
  ["0126", "d1/migrations/0126_automatic_academic_publication.sql"],
  ["0127", "d1/migrations/0127_direct_question_submissions.sql"],
  ["0128", "d1/migrations/0128_direct_verified_occurrences.sql"],
  ["0129", "d1/migrations/0129_direct_verified_occurrence_details.sql"],
  ["0130", "d1/migrations/0130_direct_draft_deletion.sql"],
  ["0131", "d1/migrations/0131_upload_only_attempts.sql"],
  ["0132", "d1/migrations/0132_question_import_v3.sql"],
  ["0133", "d1/migrations/0133_question_publication_archive.sql"],
  ["0134", "d1/migrations/0134_progress_manual_milestones_and_units.sql"],
  ["0135", "d1/migrations/0135_unit_hub_workspaces.sql"],
  ["0136", "d1/migrations/0136_my_files_2_signin.sql"],
  ["0137", "d1/migrations/0137_retire_my_files_2.sql"],
  ["0138", "d1/migrations/0138_published_video_catalogue.sql"],
  ["0139", "d1/migrations/0139_published_video_study.sql"],
  ["0140", "d1/migrations/0140_published_video_lesson_details.sql"],
  ["0141", "d1/migrations/0141_video_transcode_jobs.sql"],
];

if (!process.env.CLOUDFLARE_API_TOKEN || !process.env.CLOUDFLARE_ACCOUNT_ID) throw new Error("CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID are required for retained D1 migration verification.");

function wrangler(args, { capture = false } = {}) {
  const result = spawnSync(process.platform === "win32" ? "npx.cmd" : "npx", ["wrangler", ...args], { encoding: "utf8", stdio: capture ? ["ignore","pipe","pipe"] : "inherit", env: process.env });
  if (result.status !== 0) { if (capture) { if (result.stdout) process.stderr.write(result.stdout); if (result.stderr) process.stderr.write(result.stderr); } throw new Error(`wrangler ${args.join(" ")} failed with exit code ${result.status ?? "unknown"}.`); }
  return result.stdout ?? "";
}
function query(sql) {
  const output = wrangler(["d1","execute",database,"--remote",`--config=${config}`,"--json","--command",sql], { capture: true });
  const start = output.indexOf("["); if (start < 0) throw new Error(`Unexpected Wrangler JSON output: ${output.slice(0,500)}`);
  return JSON.parse(output.slice(start));
}
const ledgerResult = query("SELECT version FROM _ca_schema_migrations WHERE version BETWEEN '0012' AND '0058' ORDER BY version;");
const applied = new Set((ledgerResult?.[0]?.results ?? []).map((row) => String(row.version)));
const mobileAuthLedger = query("SELECT version FROM _ca_schema_migrations WHERE version IN ('0059','0060');");
for (const row of mobileAuthLedger?.[0]?.results ?? []) applied.add(String(row.version));
const mobilePushLedger = query("SELECT version FROM _ca_schema_migrations WHERE version='0061';");
for (const row of mobilePushLedger?.[0]?.results ?? []) applied.add(String(row.version));
const mobileDeletionLedger = query("SELECT version FROM _ca_schema_migrations WHERE version='0062';");
for (const row of mobileDeletionLedger?.[0]?.results ?? []) applied.add(String(row.version));
const mobileReleaseLedger = query("SELECT version FROM _ca_schema_migrations WHERE version IN ('0063','0064','0065','0066','0067','0068','0069','0070','0071','0072','0073','0074','0075','0076','0077','0078','0079','0080','0081','0082','0083','0084','0085','0086','0087','0088','0089','0090','0091','0092','0093','0094','0095','0096','0097','0098','0099','0100','0101','0102','0103','0104','0105','0106','0107','0108');");
for (const row of mobileReleaseLedger?.[0]?.results ?? []) applied.add(String(row.version));
const academicLedger = query("SELECT version FROM _ca_schema_migrations WHERE version IN ('0109','0110','0111','0112','0113','0114','0115','0116','0117','0118','0119','0120','0121','0122','0123','0124','0125','0126','0127','0128','0129','0130','0131','0132','0133','0134','0135','0136','0137','0138','0139','0140','0141');");
for (const row of academicLedger?.[0]?.results ?? []) applied.add(String(row.version));
if (migrations.some(([version]) => version >= "0109" && !applied.has(version))) {
  const checkpoint = JSON.parse(wrangler(["d1","time-travel","info",database,`--config=${config}`,"--json"], { capture: true }));
  if (!checkpoint.bookmark) throw new Error("D1 recovery bookmark unavailable before academic migrations.");
  console.log(`[retained-d1] Academic rollout recovery bookmark: ${checkpoint.bookmark}`);
}
for (const [version,file] of migrations) {
  if (applied.has(version)) { console.log(`[retained-d1] ${version} already applied; skipping replay.`); continue; }
  console.log(`[retained-d1] applying ${version} from ${file}`);
  if (version === "0073") {
    const columns=query("PRAGMA table_info(razorpay_subscriptions);")?.[0]?.results??[];
    if(columns.some(column=>column.name==='failure_paid_through_at')){
      // The initial P5 import completed but omitted its ledger INSERT. Recover
      // only an exact complete schema; never replay ALTER or guess partial state.
      const sql=readFileSync(file,"utf8"),objects=query(`SELECT name,type,sql FROM sqlite_master WHERE name IN (${p5SchemaNames.map(name=>`'${name}'`).join(',')});`)?.[0]?.results??[];
      verifyP5MigrationLayout(sql,objects,columns);
      const ledger=sql.match(/INSERT OR IGNORE INTO _ca_schema_migrations[\s\S]*?;/)?.[0];
      if(!ledger)throw new Error("Phase 5 migration has no completion ledger entry.");
      wrangler(["d1","execute",database,"--remote",`--config=${config}`,"--command",ledger]);
      continue;
    }
  }
  if (version === "0066") {
    const columns = query("PRAGMA table_info(community_messages);")?.[0]?.results ?? [];
    if (columns.some((column) => column.name === "client_message_id")) {
      // Older manual runs could apply the ALTER without recording 0066.
      const alter = "ALTER TABLE community_messages ADD COLUMN client_message_id TEXT;";
      const sql = readFileSync(file, "utf8");
      if (!sql.startsWith(alter)) throw new Error("Unexpected 0066 migration layout; refusing partial replay.");
      wrangler(["d1","execute",database,"--remote",`--config=${config}`,"--command",sql.slice(alter.length)]);
      continue;
    }
  }
  const transportDir=mkdtempSync(join(tmpdir(),'ca-d1-transport-')),transportFile=join(transportDir,'migration.sql');
  try{writeFileSync(transportFile,d1TransportSql(readFileSync(file,'utf8')));wrangler(["d1","execute",database,"--remote",`--config=${config}`,`--file=${transportFile}`]);}finally{rmSync(transportDir,{recursive:true,force:true});}
}
const versions=migrations.map(([version])=>`'${version}'`).join(",");
const verification=query(`SELECT version FROM _ca_schema_migrations WHERE version IN (${versions}) ORDER BY version; PRAGMA foreign_key_check;`);
const verified=new Set((verification?.[0]?.results??[]).map((row)=>String(row.version)));
const missing=migrations.map(([version])=>version).filter((version)=>!verified.has(version));
if(missing.length)throw new Error(`Retained D1 migrations missing after apply: ${missing.join(", ")}`);
const fkViolations=verification?.[1]?.results??[];if(fkViolations.length)throw new Error(`D1 foreign-key verification failed with ${fkViolations.length} violation(s).`);
const requiredTables=["mobile_sync_entities","mobile_sync_changes","mobile_sync_mutation_receipts","community_sequence_events","native_push_devices"];
const tableRows=query("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('mobile_sync_entities','mobile_sync_changes','mobile_sync_mutation_receipts','community_sequence_events','native_push_devices');")?.[0]?.results??[];
const present=new Set(tableRows.map((row)=>String(row.name)));
const absent=requiredTables.filter((name)=>!present.has(name));
if(absent.length)throw new Error(`Retained D1 mobile tables missing after apply: ${absent.join(", ")}`);
const files2Schema=query("SELECT name,type FROM sqlite_master WHERE name IN ('my_files_2_authorization_codes','my_files_2_authorization_expiry');")?.[0]?.results??[];
if(files2Schema.length)throw new Error("Retired My Files 2.0 authorization-code schema still exists.");
console.log(`[retained-d1] PASS: ${migrations.length} required migrations present; mobile tables present; foreign keys clean.`);
