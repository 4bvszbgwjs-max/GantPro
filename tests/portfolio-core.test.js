const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const html = fs.readFileSync("index.html", "utf8");
const date = (value) => Date.parse(value + "T00:00:00Z") / 86400000;

function block(from, to) {
  const start = html.indexOf(from);
  const end = html.indexOf(to, start + from.length);
  assert.ok(start >= 0, "не найден блок: " + from);
  assert.ok(end > start, "не найден конец блока: " + to);
  return html.slice(start, end);
}

const context = {};
vm.createContext(context);
vm.runInContext(
  fs.readFileSync("src/calendar-core.js", "utf8"),
  context,
);
vm.runInContext(
  fs.readFileSync("src/planning-core.js", "utf8"),
  context,
);
vm.runInContext(
  fs.readFileSync("src/effort-core.js", "utf8"),
  context,
);
vm.runInContext(
  block("function availableHours(", "function weekLoad(") +
    "\n;globalThis.availableHours = availableHours;",
  context,
);
vm.runInContext(
  block("function effortHoursForDay(", "function plannedHours(") +
    "\n;globalThis.plannedEntries = plannedEntries;",
  context,
);
vm.runInContext(
  block("function taskPlanned(", "function taskHasPerson(") +
    "\n;globalThis.taskPlanned = taskPlanned;",
  context,
);
vm.runInContext(
  block("function assignTask(", "const total") +
    "\n;globalThis.assignTask = assignTask;",
  context,
);
const fittingContext = {
  calendarCore: context.calendarCore,
  absenceOn: () => null,
};
vm.createContext(fittingContext);
vm.runInContext(
  block("function nextAvailableDayIn(", "function shiftTasksForAbsence(") +
    "\n;globalThis.nextFittingStart = nextFittingStart;",
  fittingContext,
);
const plainCalendar = {
  days: [1, 2, 3, 4, 5],
  exceptions: [],
  workdays: [],
  production: null,
};
const fitted = fittingContext.nextFittingStart(
  plainCalendar,
  "Иванов",
  date("2026-12-14"),
  10,
);
assert.equal(
  fitted,
  date("2026-12-14"),
  "десять рабочих дней не должны искать непрерывный календарный период",
);
fittingContext.absenceOn = (person, day) =>
  person === "Иванов" && day === date("2026-12-17");
assert.equal(
  fittingContext.nextFittingStart(
    plainCalendar,
    "Иванов",
    date("2026-12-14"),
    6,
  ),
  date("2026-12-18"),
  "отпуск внутри задачи должен сдвигать старт после отсутствия",
);

const shiftContext = vm.createContext({
  effortCore: context.effortCore,
  taskHasPerson: (task, name) =>
    task.a === name ||
    (task.effort?.assignees || []).some((item) => item.name === name),
  hasWorkingOverlap: () => true,
  nextFittingStart: () => 999,
  nextFittingStartForPeople: () => 999,
});
vm.runInContext(
  block("function shiftTasksForAbsence(", "function recalcAllProjects(") +
    "\n;globalThis.shiftTasksForAbsence = shiftTasksForAbsence;",
  shiftContext,
);
const shiftTask = {
  type: "task",
  a: "A",
  n: 2,
  effort: { assignees: [{ name: "B", share: 1, role: "", rate: 0 }] },
};
shiftContext.allProjects = () => [
  { calendar: { autoShift: true }, tasks: [shiftTask] },
];
shiftContext.shiftTasksForAbsence({ person: "B", to: 10 });
assert.equal(
  shiftTask.requested,
  999,
  "отпуск соисполнителя должен переносить задачу",
);
vm.runInContext(
  block("function applyWhatIf(", "function panelPicker") +
    "\n;globalThis.applyWhatIf = applyWhatIf;",
  context,
);
vm.runInContext(
  block("function assignmentCandidates(", "function assignmentHelper(") +
    "\n;globalThis.assignmentCandidates = assignmentCandidates;",
  context,
);

const calendar = {
  days: [1, 2, 3, 4, 5],
  exceptions: [],
  workdays: [],
  production: { region: "RU", years: [2026, 2027] },
};

assert.equal(
  context.workDateIn(calendar, date("2026-12-18"), 1),
  date("2026-12-21"),
  "два рабочих дня с пятницы должны заканчиваться в понедельник",
);
assert.equal(
  context.projectTaskEnd(
    { s: date("2026-12-18"), n: 2 },
    { calendar },
  ),
  date("2026-12-21"),
  "конец задачи должен считаться по рабочим дням проекта",
);

const absences = [
  {
    id: "a1",
    person: "Тест",
    from: date("2026-12-14"),
    to: date("2026-12-15"),
  },
  {
    id: "a2",
    person: "Тест",
    from: date("2026-12-15"),
    to: date("2026-12-16"),
  },
];
context.teamCapacity = () => 8;
context.allAbsences = () => absences;
context.teamWorking = (day) => context.calendarCore.workingDay(calendar, day);
context.teamCalendar = () => calendar;
assert.equal(
  context.availableHours("Тест", date("2026-12-14"), date("2026-12-20")),
  16,
  "пересекающиеся отсутствия не должны вычитаться дважды",
);
assert.equal(
  context.availableHours("Тест", date("2026-04-30"), date("2026-04-30")),
  7,
  "сокращённый рабочий день должен давать 7 часов при норме 8",
);

const saturdayProject = {
  id: "saturday-project",
  name: "Проект с рабочей субботой",
  calendar: { ...calendar, days: [1, 2, 3, 4, 5, 6] },
  tasks: [
    {
      id: "saturday-task",
      type: "task",
      name: "Пятница и суббота",
      a: "Анна",
      s: date("2026-12-18"),
      n: 2,
      h: 8,
      dep: [],
    },
  ],
};
context.allProjects = () => [saturdayProject];
const saturdayEntry = context.plannedEntries(
  "Анна",
  date("2026-12-14"),
  date("2026-12-20"),
)[0];
assert.equal(
  saturdayEntry.hours,
  16,
  "плановая загрузка должна использовать рабочие дни календаря проекта",
);

const fixedEffortProject = {
  id: "fixed-effort-project",
  name: "Фиксированная трудоёмкость",
  calendar,
  tasks: [
    {
      id: "fixed-effort-task",
      type: "task",
      name: "Десять часов",
      a: "Анна",
      s: date("2026-12-14"),
      n: 2,
      h: 8,
      dep: [],
      effort: {
        mode: "fixed_effort",
        estimate: 10,
        deadline: null,
        assignees: [{ name: "Анна", share: 1, role: "", rate: 0 }],
      },
    },
  ],
};
context.allProjects = () => [fixedEffortProject];
assert.equal(
  context.plannedEntries("Анна", date("2026-12-14"), date("2026-12-20"))[0]
    .hours,
  10,
  "фиксированная трудоёмкость не должна резервировать две полные смены",
);

const milestoneProject = {
  id: "milestone-project",
  name: "Проект с вехой",
  calendar,
  tasks: [
    {
      id: "milestone",
      type: "mile",
      name: "Контрольная точка",
      a: "Анна",
      s: date("2026-12-18"),
      n: 0,
      h: 8,
      dep: [],
    },
  ],
};
context.allProjects = () => [milestoneProject];
assert.equal(
  context.plannedEntries("Анна", date("2026-12-14"), date("2026-12-20"))
    .length,
  0,
  "веха не должна создавать часы в плановой загрузке",
);

const assignmentTask = {
  id: "assignee-test",
  type: "task",
  a: "Анна",
  logs: [{ id: "old-log", hours: 3 }],
};
const assignmentTasks = [assignmentTask];
context.T = assignmentTasks;
context.P = { absences: [], calendar: null };
context.calc = () => {};
context.find = (id) => assignmentTasks.find((task) => task.id === id);
context.change = (fn) => fn();
context.teamState = () => ({ absences: [] });
context.shiftTasksForAbsence = () => {};
context.applyWhatIf("assignee-test", {
  days: 0,
  assignee: "Борис",
  absenceFrom: null,
});
assert.equal(assignmentTask.a, "Борис", "исполнитель должен измениться");
assert.equal(
  assignmentTask.logs[0].assignee,
  "Анна",
  "старая запись журнала должна остаться за прежним исполнителем",
);

const monday = date("2026-12-21");
const tuesday = date("2026-12-22");
context.P = { id: "assignment-project", calendar };
context.allPeople = () => ["Анна"];
context.allAbsences = () => [];
context.end = (task) => task.s + task.n - 1;
context.plannedEntries = () => [
  {
    task: { id: "busy-task", h: 8 },
    project: { id: "busy-project", calendar },
    from: monday,
    to: monday,
    hours: 8,
    days: 1,
  },
];
context.availableHours = (name, from, to) => (from === to ? 8 : 16);
context.dayAvailability = () => 8;
context.dayLoad = (name, date) => (date === monday ? 8 : 0);
assert.equal(
  context
    .assignmentCandidates({
      id: "new-task",
      type: "task",
      s: monday,
      n: 2,
      h: 4,
    })
    .find((item) => item.name === "Анна").fits,
  false,
  "занятость в понедельник должна учитываться отдельно от свободного вторника",
);

console.log("portfolio-core: ok");
