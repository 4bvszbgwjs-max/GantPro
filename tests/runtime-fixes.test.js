const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const html = fs.readFileSync(
  path.join(__dirname, "..", "index.html"),
  "utf8",
);

function block(startText, endText) {
  const start = html.indexOf(startText);
  const end = html.indexOf(endText, start);
  assert.ok(start >= 0, `не найден блок: ${startText}`);
  assert.ok(end > start, `не найден конец блока: ${endText}`);
  return html.slice(start, end);
}

const restoreContext = vm.createContext({
  copy: structuredClone,
  confirm: () => true,
  db: null,
  P: null,
  change: (fn) => {
    fn();
    restoreContext.P = restoreContext.db.projects[restoreContext.db.i];
  },
});
const previousProject = {
  id: "keepid",
  name: "Текущий",
  tasks: [],
  history: [{ date: 1, data: { name: "Предыдущий", tasks: [] } }],
  baselines: [{ name: "План" }],
  views: [{ id: "view1", name: "Вид", state: {} }],
  columns: ["name"],
};
restoreContext.db = { i: 0, projects: [previousProject] };
restoreContext.P = previousProject;
vm.runInContext(
  block("function restoreVersion(", "function baselineMenu(") +
    "\n;globalThis.restoreVersion = restoreVersion;",
  restoreContext,
);
restoreContext.restoreVersion(0);
assert.equal(
  restoreContext.db.projects[0].id,
  "keepid",
  "восстановление версии должно сохранять id проекта",
);
assert.equal(restoreContext.db.projects[0].name, "Предыдущий");

const salvageContext = vm.createContext({
  copy: structuredClone,
  validateProject: (project) => {
    if (project.name === "bad") throw Error("bad project");
  },
  validateTeam: () => {},
  validateWorkspace: () => {},
  checkWorkspaceSchedule: () => {},
});
vm.runInContext(
  fs.readFileSync(
    path.join(__dirname, "..", "src", "storage-core.js"),
    "utf8",
  ),
  salvageContext,
);
vm.runInContext(
  block("function salvageWorkspace(", "function archiveRecovery(") +
    "\n;globalThis.salvageWorkspace = salvageWorkspace;",
  salvageContext,
);
const recovered = salvageContext.salvageWorkspace({
  i: 0,
  projects: [
    { id: "good", name: "Хороший", tasks: [] },
    { id: "bad", name: "bad", tasks: [] },
  ],
  team: {
    absences: [
      {
        id: "leave1",
        person: "Анна",
        from: 20800,
        to: 20801,
        type: "Отпуск",
        note: "",
      },
    ],
    capacity: [{ name: "Анна", hours: 8 }],
    calendar: null,
  },
});
assert.equal(recovered.projects.length, 1);
assert.equal(recovered.dropped.length, 1);
assert.equal(
  recovered.team.absences[0].id,
  "leave1",
  "salvage не должен терять команду",
);

const logoutContext = vm.createContext({
  session: { access_token: "token" },
  dirty: false,
  saving: false,
  confirm: () => true,
  clearTimeout: () => {},
  api: () => ({ catch: () => {} }),
  localDB: { i: 0, projects: [], team: {} },
  replaceDB: () => {},
  vault: { token: "github-pat" },
  copies: [{ name: "copy.json" }],
  pendingVersion: null,
  timer: null,
  refresh: null,
  retry: null,
  draftStored: false,
  conflict: false,
  localStorage: {
    getItem: () => null,
    removeItem: () => {},
  },
  recoveryArchiveKey: () => "gantpro.v1.recovery.local",
  lastGoodAtKey: "gantpro.v1.lastgood.local.at",
  sessionStorage: {
    getItem: () => null,
    setItem: () => {},
    removeItem: () => {},
  },
  backupErrorKey: "gantpro.v1.backup.error.local",
});
vm.runInContext(
  block("function logout(", "window.addEventListener(") +
    "\n;globalThis.logout = logout;",
  logoutContext,
);
logoutContext.logout();
assert.equal(
  logoutContext.vault,
  null,
  "выход должен очищать GitHub-токен",
);
assert.equal(
  logoutContext.copies.length,
  0,
  "выход должен очищать список GitHub-копий",
);

const defaults = {
  url: "https://defaultproject1234.supabase.co",
  pk: "sb_publishable_default",
};
const stored = { value: "не json" };
const configContext = vm.createContext({
  defaults,
  configKey: "gant.supabase",
  localStorage: {
    getItem: () => stored.value,
  },
});
vm.runInContext(
  block("function readConfig(", "let config") +
    "\n;globalThis.readConfig = readConfig;",
  configContext,
);
assert.equal(
  configContext.readConfig().url,
  defaults.url,
  "повреждённый JSON должен откатывать конфиг на defaults",
);
stored.value = JSON.stringify({
  url: "https://evil.example.com",
  pk: "sb_publishable_evil",
});
assert.equal(
  configContext.readConfig().pk,
  defaults.pk,
  "недопустимый Supabase URL должен откатывать конфиг на defaults",
);
stored.value = JSON.stringify({
  url: "https://abcdefghijklmnopqrst.supabase.co/",
  pk: "sb_publishable_custom",
});
assert.deepEqual(
  { ...configContext.readConfig() },
  {
    url: "https://abcdefghijklmnopqrst.supabase.co",
    pk: "sb_publishable_custom",
  },
  "валидный конфиг должен читаться и нормализоваться",
);

console.log("runtime-fixes: ok");
