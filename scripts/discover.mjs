import fs from "node:fs/promises";
import path from "node:path";

const OUT = path.resolve("data/jobs.json");
const MAX_PER_SOURCE = 350;
const timeout = (ms) => AbortSignal.timeout(ms);

async function json(url) {
  const response = await fetch(url, {
    headers: { accept: "application/json", "user-agent": "ApplyPilot personal job discovery/1.0" },
    signal: timeout(30000)
  });
  if (!response.ok) throw new Error(`HTTP ${response.status} from ${new URL(url).hostname}`);
  return response.json();
}

function stripHtml(value = "") {
  return String(value).replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&").replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();
}
function stableId(source, id, url) {
  return String(id || url || "").trim() || `${source}-${Math.random().toString(36).slice(2)}`;
}
function normalizeRemoteOk(item) {
  const url = item.url || (item.slug ? `https://remoteok.com/remote-jobs/${item.slug}` : "");
  return {
    id: stableId("remoteok", item.id, url),
    title: item.position || item.title || "",
    company: item.company || "Unknown company",
    location: item.location || "Remote (country eligibility must be checked)",
    url,
    source: "Remote OK",
    sourceUrl: "https://remoteok.com/",
    description: stripHtml(item.description || "").slice(0, 6500),
    employmentType: "",
    tags: Array.isArray(item.tags) ? item.tags : [],
    postedAt: item.date || null,
    remote: true,
    applicationUrl: item.apply_url || ""
  };
}
function normalizeJobicy(item) {
  const url = item.url || "";
  return {
    id: stableId("jobicy", item.id, url),
    title: item.jobTitle || "",
    company: item.companyName || "Unknown company",
    location: item.jobGeo || "Remote (eligibility varies)",
    url,
    source: "Jobicy",
    sourceUrl: "https://jobicy.com/",
    description: stripHtml(item.jobDescription || item.jobExcerpt || "").slice(0, 6500),
    employmentType: Array.isArray(item.jobType) ? item.jobType.join(", ") : String(item.jobType || ""),
    tags: Array.isArray(item.jobIndustry) ? item.jobIndustry : [],
    postedAt: item.pubDate || null,
    remote: true,
    level: item.jobLevel || ""
  };
}

const results = await Promise.allSettled([
  json("https://remoteok.com/api"),
  json("https://jobicy.com/api/jobs?count=100")
]);
const jobs = [];
const failures = [];
if (results[0].status === "fulfilled") {
  const rows = Array.isArray(results[0].value) ? results[0].value.slice(1) : [];
  jobs.push(...rows.map(normalizeRemoteOk).filter(j => j.title && j.url).slice(0, MAX_PER_SOURCE));
} else failures.push(`Remote OK: ${results[0].reason?.message || results[0].reason}`);
if (results[1].status === "fulfilled") {
  const rows = Array.isArray(results[1].value.jobs) ? results[1].value.jobs : [];
  jobs.push(...rows.map(normalizeJobicy).filter(j => j.title && j.url).slice(0, MAX_PER_SOURCE));
} else failures.push(`Jobicy: ${results[1].reason?.message || results[1].reason}`);

if (!jobs.length) throw new Error("No job source returned usable jobs. " + failures.join(" | "));
const unique = new Map();
for (const job of jobs) {
  const key = job.url.toLowerCase().replace(/\/$/, "");
  if (!unique.has(key)) unique.set(key, job);
}
const normalized = [...unique.values()].sort((a,b) => (Date.parse(b.postedAt || "") || 0) - (Date.parse(a.postedAt || "") || 0));
let previous = null;
try { previous = JSON.parse(await fs.readFile(OUT, "utf8")); } catch {}
const same = JSON.stringify(previous?.jobs || []) === JSON.stringify(normalized);
if (same) {
  console.log(`No listing changes; retained ${normalized.length} jobs and previous sync timestamp.`);
} else {
  await fs.mkdir(path.dirname(OUT), { recursive: true });
  await fs.writeFile(OUT, JSON.stringify({
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    sources: [
      { name: "Remote OK", url: "https://remoteok.com/", attribution: "Listings supplied by Remote OK; link to each Remote OK job page." },
      { name: "Jobicy", url: "https://jobicy.com/", attribution: "Listings supplied by Jobicy; apply links remain Jobicy URLs." }
    ],
    jobs: normalized
  }, null, 2) + "\n");
  console.log(`Updated ${normalized.length} unique jobs.`);
}
for (const failure of failures) console.warn(failure);
