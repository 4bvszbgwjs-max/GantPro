/* GantPro planning primitives: working-day offsets and task end dates. */
globalThis.workDateIn = function workDateIn(calendar, date, offset = 0) {
  if (!Number.isSafeInteger(date) || !Number.isSafeInteger(offset))
    throw Error("Некорректная дата или длительность");
  if (!calendar) return date + offset;
  const direction = offset < 0 ? -1 : 1;
  while (!calendarCore.workingDay(calendar, date)) date += direction;
  for (let count = Math.abs(offset); count; count--) {
    do {
      date += direction;
    } while (!calendarCore.workingDay(calendar, date));
  }
  return date;
};

globalThis.projectTaskEnd = function projectTaskEnd(task, project = P) {
  return workDateIn(project?.calendar, task.s, Math.max(0, task.n - 1));
};

globalThis.workingDaysBetweenIn = function workingDaysBetweenIn(
  calendar,
  from,
  to,
) {
  let count = 0;
  for (let date = from; date <= to; date++)
    if (calendarCore.workingDay(calendar, date)) count++;
  return count;
};
