import { createClient } from "@supabase/supabase-js";
import fs from "node:fs/promises";

const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error("Supabase teardown credentials missing.");
const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
let state;
try { state = JSON.parse(await fs.readFile("e2e/.state.json", "utf8")); }
catch { console.log("No E2E state file; no test users to clean."); process.exit(0); }

for (const user of state.users || []) {
  const { data: objects, error: listError } = await admin.storage.from("applypilot-resumes").list(user.id, { limit: 100 });
  if (listError) console.error(`Storage list cleanup warning for ${user.id}: ${listError.message}`);
  const paths = (objects || []).map(x => `${user.id}/${x.name}`);
  if (paths.length) {
    const { error } = await admin.storage.from("applypilot-resumes").remove(paths);
    if (error) console.error(`Storage cleanup warning: ${error.message}`);
  }
  for (const table of ["application_materials", "applications", "jobs", "resumes", "job_preferences", "profiles", "email_events", "integration_connections"]) {
    const { error } = await admin.schema("applypilot").from(table).delete().eq("user_id", user.id);
    if (error) console.error(`DB cleanup warning for ${table}/${user.id}: ${error.message}`);
  }
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) console.error(`Auth cleanup failed for ${user.id}: ${error.message}`);
  else console.log(`Deleted E2E user and associated test data: ${user.id}`);
}
await fs.rm("e2e/.state.json", { force: true });
console.log("E2E_TEARDOWN_FINISHED");
