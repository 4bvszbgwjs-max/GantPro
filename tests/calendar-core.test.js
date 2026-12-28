const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const html = fs.readFileSync("index.html", "utf8");
const match = html.match(
  /\/\* CALENDAR_CORE_START \*\/([\s\S]*?)\/\* CALENDAR_CORE_END \*\//,
);
assert.ok(match, "в index.html должен быть блок CALENDAR_CORE");

const context = {};
vm.createContext(context);
vm.runInContext(match[1] + "\n;globalThis.calendarCore = calendarCore;", context);
const core = context.calendarCore;
assert.ok(core, "calendarCore должен быть доступен");

const date = (value) => Date.parse(value + "T00:00:00Z") / 86400000;
const calendar = (year = 2026, extra = {}) => ({
  days: [1, 2, 3, 4, 5],
  exceptions: [],
  workdays: [],
  production: { region: "RU", years: [year] },
  ...extra,
});

assert.equal(core.workingDay(calendar(2026), date("2026-01-09")), false);
assert.equal(core.calendarKind(calendar(2026), date("2026-01-09")), "transfer");
assert.equal(core.workingDay(calendar(2026), date("2026-02-23")), false);
assert.equal(core.calendarKind(calendar(2026), date("2026-02-23")), "holiday");
assert.equal(core.workingDay(calendar(2026), date("2026-04-30")), true);
assert.equal(core.productionDay(calendar(2026), date("2026-04-30")).short, true);
assert.equal(core.workingDay(calendar(2027), date("2027-02-20")), true);
assert.equal(core.calendarKind(calendar(2027), date("2027-02-20")), "short-work");
assert.equal(core.workingDay(calendar(2027), date("2027-11-05")), false);
assert.equal(core.calendarKind(calendar(2027), date("2027-11-05")), "transfer");
assert.equal(core.workingDay(calendar(2027), date("2027-12-31")), false);

const manual = calendar(2026, {
  exceptions: [date("2026-05-15")],
  workdays: [date("2026-05-16")],
});
assert.equal(core.workingDay(manual, date("2026-05-15")), false);
assert.equal(core.workingDay(manual, date("2026-05-16")), true);
assert.equal(core.workingDay(manual, date("2026-05-17")), false);
assert.equal(core.workingDay(manual, date("2027-01-09")), false);
assert.equal(core.workingDay({ days: [1, 2, 3, 4, 5], exceptions: [] }, date("2026-01-09")), true);
assert.equal(core.workingDay(null, date("2026-01-09")), true);

const absences = [
  { id: "a1", person: "Анна", from: date("2026-05-04"), to: date("2026-05-08") },
];
assert.equal(core.absenceOn(absences, "Анна", date("2026-05-05")).id, "a1");
assert.equal(core.absenceOn(absences, "Илья", date("2026-05-05")), null);
assert.equal(core.absencesOn(absences, date("2026-05-08")).length, 1);

let workingDays2026 = 0;
let workingHours2026 = 0;
for (
  let current = date("2026-01-01");
  current <= date("2026-12-31");
  current++
) {
  if (!core.workingDay(calendar(2026), current)) continue;
  workingDays2026++;
  workingHours2026 += core.productionDay(calendar(2026), current)?.short
    ? 7
    : 8;
}
assert.equal(workingDays2026, 247, "в 2026 году должно быть 247 рабочих дней");
assert.equal(workingHours2026, 1972, "в 2026 году должно быть 1 972 рабочих часа");
assert.equal(core.workingDay(calendar(2026), date("2026-03-09")), false);
assert.equal(core.workingDay(calendar(2026), date("2026-05-11")), false);
assert.equal(
  core.productionDay(calendar(2026), date("2026-04-30")).short,
  true,
);
assert.equal(
  core.productionDay(calendar(2026), date("2026-06-11")).short,
  true,
);

console.log("calendar-core: ok");
