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
  html.match(/\/\* CALENDAR_CORE_START \*\/([\s\S]*?)\/\* CALENDAR_CORE_END \*\//)[1] +
    "\n;globalThis.calendarCore = calendarCore;",
  context,
);
vm.runInContext(
  block("function workDateIn(", "function workDate(") +
    "\n;globalThis.workDateIn = workDateIn;",
  context,
);
vm.runInContext(
  block("function projectTaskEnd(", "function projectDeadline") +
    "\n;globalThis.projectTaskEnd = projectTaskEnd;",
  context,
);
vm.runInContext(
  block("function availableHours(", "function weekLoad(") +
    "\n;globalThis.availableHours = availableHours;",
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
assert.equal(
  context.availableHours("Тест", date("2026-12-14"), date("2026-12-20")),
  16,
  "пересекающиеся отсутствия не должны вычитаться дважды",
);

console.log("portfolio-core: ok");
