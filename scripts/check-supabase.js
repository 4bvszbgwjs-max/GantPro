const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const defaults = html.slice(
  html.indexOf("const defaults ="),
  html.indexOf("};", html.indexOf("const defaults =")) + 2,
);
const url = defaults.match(/url:\s*"([^"]+)"/)?.[1];
const key = defaults.match(/pk:\s*"([^"]+)"/)?.[1];

if (!url || !/^sb_publishable_[\w-]+$/.test(key || "")) {
  console.error("supabase: config not found in index.html");
  process.exit(1);
}

async function request(pathname) {
  return fetch(url + pathname, {
    headers: { apikey: key },
    signal: AbortSignal.timeout(20000),
  });
}

(async () => {
  const auth = await request("/auth/v1/settings");
  if (auth.status !== 200) {
    console.error("supabase: auth settings status " + auth.status);
    process.exit(1);
  }

  const rest = await request("/rest/v1/gant_workspaces?select=version&limit=1");
  const body = await rest.text();
  if (rest.status !== 401 && rest.status !== 403) {
    console.error(
      "supabase: expected anon REST denial, got status " + rest.status,
    );
    process.exit(1);
  }
  if (!/42501|permission denied/i.test(body)) {
    console.error("supabase: anon REST denial has unexpected body");
    process.exit(1);
  }

  console.log("supabase: ok (auth 200, anon REST denied by RLS/grants)");
})().catch((error) => {
  console.error("supabase: " + error.message);
  process.exit(1);
});
