import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";

const url = process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.");
const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
const suffix = randomUUID().replaceAll("-", "").slice(0, 14);
const password = `ApE2E!${randomUUID()}aA9`;
const users = [];
try {
  for (const label of ["primary", "secondary"]) {
    const email = `applypilot-e2e-${label}-${suffix}@example.com`;
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { applypilot_e2e: true } });
    if (error) throw error;
    users.push({ id: data.user.id, email, password });
    console.log(`Created isolated ${label} E2E user (id masked in logs).`);
  }
  await fs.mkdir("e2e/artifacts", { recursive: true });
  await fs.writeFile("e2e/.state.json", JSON.stringify({ users, createdAt: new Date().toISOString() }), { mode: 0o600 });
  const envFile = process.env.GITHUB_ENV;
  if (envFile) {
    const lines = [];
    for (const [i, user] of users.entries()) {
      const prefix = i === 0 ? "E2E_USER" : "E2E_OTHER";
      lines.push(`${prefix}_ID=${user.id}`, `${prefix}_EMAIL=${user.email}`, `${prefix}_PASSWORD=${user.password}`);
      console.log(`::add-mask::${user.password}`);
      console.log(`::add-mask::${user.email}`);
    }
    await fs.appendFile(envFile, lines.join("\n") + "\n");
  }
  console.log("E2E_SETUP_OK: two email-confirmed test users created; credentials masked.");
} catch (error) {
  for (const user of users) await admin.auth.admin.deleteUser(user.id).catch(() => {});
  throw error;
}
