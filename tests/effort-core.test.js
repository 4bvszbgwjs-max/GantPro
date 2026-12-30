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
assert.equal(effortCore.cost(tasks[1], tasks), 36000);

const zeroShare = {
  ...tasks[1],
  effort: {
    ...tasks[1].effort,
    mode: "fixed_duration",
    estimate: null,
    assignees: [{ name: "Иванов", share: 0, role: "", rate: 1500 }],
  },
};
assert.equal(effortCore.packageHours(zeroShare), 0);
assert.equal(effortCore.planned(zeroShare, [zeroShare]), 0);
assert.equal(effortCore.cost(zeroShare, [zeroShare]), 0);

const multi = {
  ...tasks[1],
  effort: {
    mode: "fixed_duration",
    estimate: null,
    deadline: null,
    assignees: [
      { name: "Иванов", share: 1, role: "", rate: 1000 },
      { name: "Петров", share: 1, role: "", rate: 2000 },
    ],
  },
  logs: [],
};
assert.equal(effortCore.planned(multi, [multi]), 80);
assert.equal(
  effortCore.cost(multi, [multi]),
  120000,
  "стоимость двух исполнителей не должна удваивать часы",
);

const actualCost = {
  ...multi,
  logs: [
    { id: "a", date: 1, hours: 10, assignee: "Иванов", rate: 1000 },
    { id: "b", date: 2, hours: 4, assignee: "Петров" },
  ],
};
assert.equal(
  effortCore.actualCost(actualCost, [actualCost]),
  18000,
  "фактическая стоимость считается по фактическим часам",
);
multi.effort.assignees[0].rate = 9999;
assert.equal(
  effortCore.actualCost(actualCost, [actualCost]),
  18000,
  "изменение текущей ставки не должно менять стоимость уже записанных часов",
);

const durationOnly = {
  id: "duration-only",
  type: "task",
  parent: "",
  name: "Без оценки",
  a: "Иванов",
  n: 5,
  h: 8,
  p: 20,
  logs: [{ id: "c", date: 1, hours: 10, assignee: "Иванов" }],
};
assert.equal(effortCore.estimate(durationOnly, [durationOnly]), null);
assert.equal(effortCore.remaining(durationOnly, [durationOnly]), 30);
assert.equal(effortCore.variance(durationOnly, [durationOnly]), -30);

tasks[1].logs = [{ id: "log", date: 1, hours: 10.5, assignee: "Иванов" }];
assert.equal(effortCore.actual(tasks[1]), 10.5);
assert.equal(effortCore.remaining(tasks[1], tasks), 13.5);
assert.equal(effortCore.variance(tasks[1], tasks), -13.5);
assert.equal(effortCore.actualSum(group, tasks), 10.5);
assert.equal(effortCore.remaining(group, tasks), 54);

const fallbackGroup = { ...group, id: "fallback-group" };
const fallbackTask = {
  ...tasks[1],
  id: "fallback-task",
  parent: fallbackGroup.id,
  effort: {
    mode: "fixed_duration",
    estimate: null,
    deadline: null,
    assignees: [{ name: "Иванов", share: 1, role: "", rate: 0 }],
  },
  logs: [],
};
assert.equal(
  effortCore.remaining(fallbackGroup, [fallbackGroup, fallbackTask]),
  40,
  "итог этапа должен учитывать задачи без ручной оценки",
);
assert.equal(
  effortCore.forecast(fallbackGroup, [fallbackGroup, fallbackTask]),
  40,
  "прогноз этапа должен учитывать задачи без ручной оценки",
);

const fixedFinish = {
  id: "fixed-finish",
  type: "task",
  parent: "",
  name: "Фиксированная дата",
  a: "Иван",
  n: 2,
  h: 8,
  p: 0,
  logs: [],
  effort: {
    mode: "fixed_finish",
    estimate: 10,
    deadline: null,
    assignees: [{ name: "Иван", share: 1, role: "", rate: 1000 }],
  },
};
assert.equal(
  effortCore.planned(fixedFinish, [fixedFinish]),
  10,
  "fixed_finish должен использовать заявленную трудоёмкость",
);

assert.equal(
  effortCore.cost(fixedFinish, [fixedFinish]),
  10000,
  "fixed_finish должен считать стоимость от заявленной трудоёмкости",
);

const duplicateAssignees = {
  ...fixedFinish,
  id: "duplicate-assignees",
  effort: {
    ...fixedFinish.effort,
    assignees: [
      { name: " Иван ", share: 0.5, role: "", rate: 1000 },
      { name: "иван", share: 0.5, role: "", rate: 1200 },
    ],
  },
};
assert.equal(
  effortCore.assignees(duplicateAssignees).length,
  1,
  "основной исполнитель не должен дублироваться",
);
assert.equal(
  effortCore.assignees(duplicateAssignees)[0].share,
  1,
  "доли дубликатов должны сливаться",
);

const forecastGroup = { ...group, id: "forecast-group" };
const coOnly = {
  ...fixedFinish,
  id: "co-only",
  effort: {
    ...fixedFinish.effort,
    assignees: [{ name: "Пётр", share: 0.5, role: "", rate: 1000 }],
  },
};
assert.equal(
  effortCore
    .assignees(coOnly)
    .reduce((total, item) => total + item.share, 0),
  1,
  "неявный основной исполнитель не должен увеличивать сумму долей",
);
assert.equal(
  effortCore.assignees(coOnly).find((item) => item.name === "Иван").share,
  0.5,
  "основной исполнитель получает оставшуюся долю",
);

assert.equal(
  effortCore.forecast(forecastGroup, [
    forecastGroup,
    leaf("f20", "forecast-group", 20),
    leaf("f12", "forecast-group", 12),
  ]),
  32,
  "прогноз этапа должен суммировать прогнозы задач",
);
assert.equal(
  effortCore.loadPercent(
    fixedFinish,
    [fixedFinish],
    null,
    null,
    null,
    () => 0,
  ),
  null,
  "при нулевой доступности загрузка не должна показывать число",
);
assert.equal(
  effortCore.loadPercent(
    fixedFinish,
    [fixedFinish],
    null,
    null,
    null,
    () => 20,
  ),
  50,
  "загрузка должна считаться от фактической доступности",
);

console.log("effort-core: ok");
