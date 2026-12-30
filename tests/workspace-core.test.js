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

const context = vm.createContext({
  console,
  structuredClone,
  copy: structuredClone,
  today: Date.UTC(2026, 11, 18),
  importLimits: {
    projects: 500,
    tasks: 5000,
    history: 12,
    baselines: 100,
    logs: 1000,
    fileBytes: 5 * 1024 * 1024,
  },
  validateProject: () => {},
  uid: () => "p1",
  recoveryIncomplete: false,
  recoveryUnrecoverable: false,
  recoveryDetails: [],
  cloudState: "ready",
  syncText: "",
  dirty: false,
  updateChip: () => {},
  sync: () => {},
});

vm.runInContext(
  fs.readFileSync(path.join(__dirname, "..", "src", "storage-core.js"), "utf8"),
  context,
);
vm.runInContext(
  fs.readFileSync(path.join(__dirname, "..", "src", "workspace-core.js"), "utf8"),
  context,
);
vm.runInContext(
  block("function validateTeam(", "function validateWorkspace(") +
    "\n;globalThis.validateTeam = validateTeam;",
  context,
);
vm.runInContext(
  block("function validateWorkspace(", "function importProject(") +
    "\n;globalThis.validateWorkspace = validateWorkspace;",
  context,
);
vm.runInContext(
  block("function plural(", "function calendarDifference(") +
    "\n;globalThis.plural = plural;",
  context,
);

const workspace = {
  i: 0,
  projects: [{ id: "p1", name: "Проект", tasks: [] }],
  team: {
    absences: [],
    capacity: [{ name: "Анна", hours: 8 }],
    calendar: null,
  },
};

assert.doesNotThrow(
  () => context.validateWorkspace(structuredClone(workspace)),
  "корректное рабочее пространство должно импортироваться",
);

const broken = structuredClone(workspace);
broken.team.absences = "не массив";
assert.throws(
  () => context.validateWorkspace(broken),
  /пространств/i,
  "некорректный список отсутствий должен отклоняться",
);
const tooManyProjects = {
  ...structuredClone(workspace),
  projects: Array.from({ length: 501 }, (_, index) => ({
    id: "p" + index,
    name: "Проект " + index,
    tasks: [],
  })),
};
assert.throws(
  () => context.validateWorkspace(tooManyProjects),
  /пространств/i,
  "слишком большое рабочее пространство должно отклоняться",
);

const normalized = context.normalizeWorkspace({
  i: 99,
  projects: [
    {
      id: "normalized",
      name: "Д".repeat(300),
      tasks: [],
    },
  ],
});
assert.equal(normalized.i, 0, "неверный индекс проекта должен исправляться");
assert.equal(
  normalized.projects[0].name.length,
  200,
  "длинное имя проекта должно нормализоваться",
);
assert.equal(
  JSON.stringify(normalized.team),
  JSON.stringify({ absences: [], capacity: [], calendar: null }),
  "отсутствующая команда должна получать безопасные значения",
);

context.db = {
  i: 0,
  projects: [{ id: "p1", name: "Проект", tasks: [] }],
  team: {
    absences: [],
    capacity: [{ name: "Анна", hours: 8 }],
    calendar: null,
  },
};
context.allProjects = () => context.db.projects;
context.teamState = () => context.db.team;
context.copy = structuredClone;
context.confirm = () => true;
context.clearFilter = () => {};
context.change = (fn) => {
  fn();
  return true;
};
vm.runInContext(
  block("function teamDiff(", "function validateTeam(") +
    "\n;globalThis.teamDiff = teamDiff;",
  context,
);
vm.runInContext(
  block("function workspacePayload(", "function downloadWorkspace(") +
    "\n;globalThis.workspacePayload = workspacePayload;",
  context,
);
vm.runInContext(
  block("function importWorkspace(", "function downloadFile(") +
    "\n;globalThis.importWorkspace = importWorkspace;",
  context,
);

const exported = context.workspacePayload();
assert.equal(exported.format, "gantpro-workspace");
assert.equal(exported.version, 1);
assert.equal(exported.projects.length, 1);
assert.equal(exported.team.capacity[0].hours, 8);
exported.projects[0].name = "Изменён снаружи";
assert.equal(
  context.db.projects[0].name,
  "Проект",
  "экспорт должен быть независимой копией",
);

const remoteCalendar = {
  days: [1, 2, 3, 4, 5],
  exceptions: [],
  workdays: [],
  production: { region: "RU", years: [2026] },
  autoShift: false,
};
const mergedTeam = context.mergeTeamState(
  {
    absences: [
      {
        id: "remoteleave",
        person: "Анна",
        from: 20800,
        to: 20801,
        type: "Отпуск",
        note: "сервер",
      },
    ],
    capacity: [
      { name: "Анна", hours: 6 },
      { name: "Борис", hours: 6 },
    ],
    calendar: remoteCalendar,
  },
  {
    absences: [
      {
        id: "draftleave",
        person: "Анна",
        from: 20808,
        to: 20809,
        type: "Отпуск",
        note: "черновик",
      },
    ],
    capacity: [{ name: "Анна", hours: 5 }],
    calendar: null,
  },
);
assert.equal(
  mergedTeam.absences
    .map((item) => item.id)
    .sort()
    .join(","),
  "draftleave,remoteleave",
  "при сохранении обеих версий отпуска из черновика и сервера должны остаться",
);
assert.equal(
  mergedTeam.capacity.find((item) => item.name === "Анна").hours,
  6,
  "серверная норма не должна перезаписываться устаревшей нормой черновика",
);
assert.equal(
  mergedTeam.capacity.find((item) => item.name === "Борис").hours,
  6,
  "норма, которая есть только на сервере, должна сохраниться",
);
assert.equal(
  JSON.stringify(mergedTeam.calendar),
  JSON.stringify(remoteCalendar),
  "календарь сервера не должен теряться, если в черновике его нет",
);
const teamChanges = context.teamDiff(
  {
    absences: [],
    capacity: [{ name: "Анна", hours: 6 }],
    calendar: remoteCalendar,
  },
  {
    absences: [
      {
        id: "draftleave",
        person: "Анна",
        from: 20808,
        to: 20809,
        type: "Отпуск",
        note: "черновик",
      },
    ],
    capacity: [{ name: "Анна", hours: 8 }],
    calendar: null,
  },
);
assert.equal(
  teamChanges.some(
    (item) =>
      item.kind === "capacity" &&
      item.name === "Анна" &&
      item.remote === 6 &&
      item.draft === 8,
  ),
  true,
  "diff должен показывать конфликт нормы 6/8",
);
assert.equal(
  teamChanges.some(
    (item) => item.kind === "absence" && item.name === "Анна",
  ),
  true,
  "diff должен показывать отпуск из черновика",
);

const imported = {
  format: "gantpro-workspace",
  version: 1,
  i: 0,
  projects: [{ id: "p2", name: "Импорт", tasks: [] }],
  team: {
    absences: [],
    capacity: [{ name: "Борис", hours: 6 }],
    calendar: null,
  },
};
context.confirm = () => false;
context.importWorkspace(imported);
assert.equal(
  context.db.projects[0].name,
  "Проект",
  "отмена подтверждения не должна менять пространство",
);
context.confirm = () => true;
context.importWorkspace(imported);
assert.equal(context.db.projects[0].name, "Импорт");
assert.equal(context.db.team.capacity[0].name, "Борис");
assert.equal(context.workspacePayload().projects[0].name, "Импорт");

context.cloudState = "recovery";
context.recoveryUnrecoverable = true;
context.recoveryIncomplete = false;
context.confirm = () => true;
context.importWorkspace(imported);
assert.equal(
  context.cloudState,
  "ready",
  "recovery import must unlock cloud state",
);

const historyContext = vm.createContext({
  copy: structuredClone,
  db: {
    i: 0,
    projects: [{ id: "oldproject", name: "Старый", tasks: [], history: [] }],
  },
  P: null,
  undo: [],
  redo: [],
  dlg: { close: () => {} },
  render: () => {},
  persist: () => {},
  alert: () => {},
  calc: () => {
    historyContext.P =
      historyContext.db.projects[historyContext.db.i];
  },
  remember: (project, previous) => {
    historyContext.remembered = [project.id, previous.id];
  },
});
vm.runInContext(
  block("function change(", "function back(") +
    "\n;globalThis.change = change;",
  historyContext,
);
historyContext.change(() => {
  historyContext.db = {
    i: 0,
    projects: [{ id: "newproject", name: "Новый", tasks: [], history: [] }],
  };
});
assert.equal(
  historyContext.remembered,
  undefined,
  "замена проекта другим не должна добавлять старый проект в историю",
);

console.log("workspace-core: ok");
