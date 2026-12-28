/* GantPro calendar core: Russian production calendar and working-day rules. */
const CALENDAR_CORE_DAY = 86400000;
const PRODUCTION_CALENDARS = {
  2026: {
    region: "RU",
    source: "Постановление Правительства РФ от 24.09.2025 № 1466",
    holidays: [
      "2026-01-01",
      "2026-01-02",
      "2026-01-03",
      "2026-01-04",
      "2026-01-05",
      "2026-01-06",
      "2026-01-07",
      "2026-01-08",
      "2026-02-23",
      "2026-03-08",
      "2026-03-09",
      "2026-05-01",
      "2026-05-09",
      "2026-05-11",
      "2026-06-12",
      "2026-11-04",
    ],
    transfers: [
      { from: "2026-01-03", to: "2026-01-09" },
      { from: "2026-01-04", to: "2026-12-31" },
    ],
    workdays: [],
    shortDays: ["2026-04-30", "2026-05-08", "2026-06-11", "2026-11-03"],
  },
  2027: {
    region: "RU",
    source: "Постановление Правительства РФ от 17.09.2026 № 1187",
    holidays: [
      "2027-01-01",
      "2027-01-02",
      "2027-01-03",
      "2027-01-04",
      "2027-01-05",
      "2027-01-06",
      "2027-01-07",
      "2027-01-08",
      "2027-02-23",
      "2027-03-08",
      "2027-05-01",
      "2027-05-03",
      "2027-05-09",
      "2027-05-10",
      "2027-06-12",
      "2027-06-14",
      "2027-11-04",
    ],
    transfers: [
      { from: "2027-01-02", to: "2027-11-05" },
      { from: "2027-01-03", to: "2027-12-31" },
      { from: "2027-02-20", to: "2027-02-22" },
    ],
    workdays: ["2027-02-20"],
    shortDays: ["2027-02-20", "2027-04-30", "2027-06-11", "2027-11-03"],
  },
};
globalThis.calendarCore = (() => {
  const dateKey = (date) =>
    new Date(date * CALENDAR_CORE_DAY).toISOString().slice(0, 10);
  const dateYear = (date) =>
    new Date(date * CALENDAR_CORE_DAY).getUTCFullYear();
  const weekday = (date) =>
    new Date(date * CALENDAR_CORE_DAY).getUTCDay();
  const normalDays = (calendar) =>
    Array.isArray(calendar?.days) && calendar.days.length
      ? calendar.days
      : [1, 2, 3, 4, 5];
  function productionData(calendar, date) {
    const production = calendar?.production;
    if (!production) return null;
    const years = Array.isArray(production.years)
      ? production.years
      : [2026, 2027];
    const year = dateYear(date);
    return years.includes(year) ? PRODUCTION_CALENDARS[year] || null : null;
  }
  function productionDay(calendar, date) {
    const data = productionData(calendar, date);
    if (!data) return null;
    const key = dateKey(date);
    const transfer = data.transfers.find((item) => item.to === key);
    return {
      holiday: data.holidays.includes(key),
      transfer: !!transfer,
      transferFrom: transfer?.from || "",
      workday: data.workdays.includes(key),
      short: data.shortDays.includes(key),
      source: data.source,
      region: data.region,
      date: key,
    };
  }
  function workingDay(calendar, date) {
    if (!calendar) return true;
    if ((calendar.workdays || []).includes(date)) return true;
    if ((calendar.exceptions || []).includes(date)) return false;
    const production = productionDay(calendar, date);
    if (production?.holiday || production?.transfer) return false;
    if (production?.workday) return true;
    return normalDays(calendar).includes(weekday(date));
  }
  function calendarKind(calendar, date) {
    if (!calendar) return "";
    if ((calendar.workdays || []).includes(date)) return "manual-work";
    if ((calendar.exceptions || []).includes(date)) return "manual-off";
    const production = productionDay(calendar, date);
    if (production?.holiday) return "holiday";
    if (production?.transfer) return "transfer";
    if (production?.workday)
      return production.short ? "short-work" : "work";
    if (!normalDays(calendar).includes(weekday(date))) return "weekend";
    return production?.short ? "short" : "work";
  }
  function dayHours(calendar, date, capacity) {
    const value = Math.max(0, Number(capacity) || 0);
    return productionDay(calendar, date)?.short
      ? Math.max(0, value - 1)
      : value;
  }
  function absenceOn(absences, person, date) {
    return (
      (absences || []).find(
        (item) =>
          item.person === person &&
          date >= item.from &&
          date <= item.to,
      ) || null
    );
  }
  function absencesOn(absences, date) {
    return (absences || []).filter(
      (item) => date >= item.from && date <= item.to,
    );
  }
  return {
    productionDay,
    workingDay,
    calendarKind,
    dayHours,
    absenceOn,
    absencesOn,
    dateKey,
    dateYear,
  };
})();
