/* GantPro workspace primitives shared by local and cloud validation. */
globalThis.validDate = function validDate(value) {
  return Number.isSafeInteger(value) && Math.abs(value - today) <= 36500;
};

globalThis.validCalendar = function validCalendar(calendar) {
  if (!calendar) return true;
  return (
    Array.isArray(calendar.days) &&
    calendar.days.length &&
    calendar.days.every(
      (day) => Number.isSafeInteger(day) && day >= 0 && day <= 6,
    ) &&
    Array.isArray(calendar.exceptions) &&
    calendar.exceptions.every(validDate) &&
    (calendar.workdays == null ||
      (Array.isArray(calendar.workdays) &&
        calendar.workdays.every(validDate))) &&
    (calendar.production == null ||
      (typeof calendar.production === "object" &&
        typeof calendar.production.region === "string" &&
        Array.isArray(calendar.production.years) &&
        calendar.production.years.every(
          (year) => year === 2026 || year === 2027,
        ))) &&
    (calendar.autoShift == null ||
      typeof calendar.autoShift === "boolean")
  );
};
