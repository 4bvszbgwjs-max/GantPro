const assert = require("node:assert/strict");

require("../src/effort-core.js");

const { effortCore } = globalThis;

const leaf = (id, parent, estimate, extra = {}) => ({
  id,
  parent,
  type: "task",
  name: id,
  a: "Иванов",
  n: 5,
  h: 8,
  p: 0,
  logs: [],
  effort: {
    mode: "fixed_effort",
    estimate,
    deadline: null,
    assignees: [{ name: "Иванов", share: 1, role: "", rate: 0 }],
  },
  ...extra,
});

const group = {
  id: "group",
  parent: "",
  type: "group",
  name: "Этап",
  a: "",
  n: 0,
  h: 8,
  p: 0,
  logs: [],
};

const tasks = [
  group,
  leaf("a", "group", 24),
  leaf("b", "group", 40.5),
  {
    id: "mile",
    parent: "",
    type: "mile",
    name: "Веха",
    a: "",
    n: 0,
    h: 8,
    p: 0,
  },
];

assert.equal(
  effortCore.normalizeEffort({ id: "old", type: "task", n: 2, h: 8 }).mode,
  "fixed_duration",
  "старая задача без effort должна использовать фиксированную длительность",
);
assert.equal(
  effortCore.normalizeEffort({ id: "old", type: "task" }).assignees.length,
  0,
);
assert.equal(effortCore.normalizeEffort(tasks[1]).estimate, 24);
assert.equal(effortCore.normalizeEffort(tasks[1]).assignees[0].share, 1);
assert.equal(effortCore.estimate(group, tasks), 64.5);
assert.equal(effortCore.estimate(tasks[3], tasks), null);
assert.equal(effortCore.actual(tasks[1]), 0);
assert.equal(
  effortCore.planned(tasks[1], tasks),
  24,
  "фиксированная трудоёмкость является планом",
);
assert.equal(
  effortCore.planned(
    {
      ...tasks[1],
      effort: { ...tasks[1].effort, mode: "fixed_duration" },
    },
    tasks,
  ),
  40,
);
assert.equal(
  effortCore.assignees({
    id: "legacy",
    type: "task",
    a: "Петров",
    effort: null,
  })[0].name,
  "Петров",
);
assert.equal(effortCore.durationFor(40, 8), 5);
assert.equal(effortCore.durationFor(40, 16), 3);
assert.equal(effortCore.durationFor(40, 4), 10);
assert.equal(
  effortCore.cost(tasks[1], tasks),
  24 * 1 * 0,
  "без ставки стоимость равна нулю",
);
tasks[1].effort.assignees[0].rate = 1500;
assert.equal(effortCore.cost(tasks[1], tasks), 36000);
tasks[1].effort.assignees[0].share = 0.5;
assert.equal(effortCore.cost(tasks[1], tasks), 18000);

tasks[1].logs = [{ id: "log", date: 1, hours: 10.5, assignee: "Иванов" }];
assert.equal(effortCore.actual(tasks[1]), 10.5);
assert.equal(effortCore.remaining(tasks[1], tasks), 13.5);
assert.equal(effortCore.variance(tasks[1], tasks), -13.5);
assert.equal(effortCore.actualSum(group, tasks), 10.5);
assert.equal(effortCore.remaining(group, tasks), 54);

console.log("effort-core: ok");
