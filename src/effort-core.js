/* GantPro effort primitives: estimates, actuals, plans and assignee shares. */
(function () {
  const MODES = ["fixed_effort", "fixed_duration", "fixed_finish"];

  function finite(value) {
    const number = Number(value);
    return Number.isFinite(number) ? number : 0;
  }

  function canonicalName(value) {
    return String(value || "")
      .trim()
      .replace(/\s+/g, " ");
  }

  function personKey(name) {
    return canonicalName(name).toLocaleLowerCase("ru");
  }

  function normalizeAssignee(item) {
    if (!item) return null;
    const name =
      typeof item === "string" ? canonicalName(item) : canonicalName(item.name);
    if (!name) return null;
    return {
      name,
      share: Math.min(1, Math.max(0, finite(item.share ?? 1))),
      role: String(item.role || "").slice(0, 80),
      rate: Math.max(0, finite(item.rate)),
    };
  }

  function uniqueAssignees(task) {
    const effort = normalizeEffort(task);
    const people = new Map();
    for (const item of effort?.assignees || []) {
      const key = personKey(item.name);
      if (!key) continue;
      const existing = people.get(key);
      if (existing) {
        existing.share = Math.min(1, existing.share + item.share);
        existing.rate = Math.max(existing.rate, item.rate);
        if (!existing.role && item.role) existing.role = item.role;
      } else {
        people.set(key, { ...item });
      }
    }
    const primary = canonicalName(task?.a);
    if (primary) {
      const key = personKey(primary);
      if (!people.has(key)) {
        const usedShare = [...people.values()].reduce(
          (total, item) => total + item.share,
          0,
        );
        const share = effort?.assignees.length
          ? Math.max(0, 1 - Math.min(1, usedShare))
          : 1;
        people.set(key, { name: primary, share, role: "", rate: 0 });
      }
      else {
        const item = people.get(key);
        item.name = primary;
      }
    }
    return [...people.values()];
  }

  function normalizeEffort(task) {
    if (!task || task.type === "mile") return null;
    const source = task.effort && typeof task.effort === "object" ? task.effort : {};
    const estimate =
      source.estimate == null || source.estimate === ""
        ? null
        : Math.max(0, finite(source.estimate));
    const deadline =
      Number.isSafeInteger(source.deadline) && source.deadline > 0
        ? source.deadline
        : null;
    const assignees = (Array.isArray(source.assignees) ? source.assignees : [])
      .map(normalizeAssignee)
      .filter(Boolean)
      .slice(0, 50);
    return {
      mode: MODES.includes(source.mode)
        ? source.mode
        : estimate != null
          ? "fixed_effort"
          : "fixed_duration",
      estimate,
      deadline,
      assignees,
    };
  }

  function assignees(task) {
    return uniqueAssignees(task);
  }

  function childrenOf(task, tasks) {
    return (Array.isArray(tasks) ? tasks : []).filter(
      (item) => item && item.parent === task.id,
    );
  }

  function leafSum(task, tasks, read) {
    if (!task) return null;
    if (task.type === "mile") return null;
    if (task.type === "group") {
      const children = childrenOf(task, tasks);
      const values = children.map((child) => leafSum(child, tasks, read));
      const present = values.filter((value) => value != null);
      return present.length
        ? present.reduce((total, value) => total + value, 0)
        : null;
    }
    return read(task);
  }

  function estimate(task, tasks) {
    return leafSum(task, tasks, (item) => {
      const effort = normalizeEffort(item);
      return effort && effort.estimate != null ? effort.estimate : null;
    });
  }

  function actual(task) {
    if (!task || task.type !== "task") return null;
    return (Array.isArray(task.logs) ? task.logs : []).reduce(
      (total, entry) => total + Math.max(0, finite(entry.hours)),
      0,
    );
  }

  function actualSum(task, tasks) {
    return leafSum(task, tasks, (item) => actual(item) || 0);
  }

  function packageHours(task) {
    if (!task || task.type !== "task") return 0;
    const list = assignees(task);
    const share = list.length
      ? list.reduce((total, item) => total + item.share, 0)
      : 0;
    return Math.max(0, finite(task.h)) * Math.max(0, finite(share));
  }

  function planned(task, tasks) {
    return leafSum(task, tasks, (item) => {
      const effort = normalizeEffort(item);
      if (effort && effort.estimate != null && effort.mode !== "fixed_duration")
        return effort.estimate;
      const duration = Math.max(0, finite(item.n));
      const daily = packageHours(item);
      return duration * daily;
    });
  }

  function remaining(task, tasks) {
    const plan = planned(task, tasks);
    const spent = actualSum(task, tasks);
    return plan == null || spent == null ? null : plan - spent;
  }

  function variance(task, tasks) {
    const plan = planned(task, tasks);
    const spent = actualSum(task, tasks);
    return plan == null || spent == null ? null : spent - plan;
  }

  function loadPercent(
    task,
    tasks,
    calendarCore,
    workDateIn,
    calendar,
    availability,
  ) {
    if (!task || task.type !== "task") return null;
    const plannedHours = planned(task, tasks);
    if (plannedHours == null) return null;
    const duration = Math.max(1, finite(task.n));
    const people = assignees(task);
    if (!people.length) return plannedHours > 0 ? null : 0;
    if (people.reduce((sum, person) => sum + person.share, 0) <= 0) return 0;
    let available = 0;
    if (typeof availability === "function") {
      const finish = workDateIn
        ? workDateIn(calendar, task.s, duration - 1)
        : task.s + duration - 1;
      for (const person of people)
        available += Math.max(
          0,
          finite(availability(person.name, task.s, finish)),
        );
    } else {
      for (let index = 0; index < duration; index++) {
        const date = workDateIn
          ? workDateIn(calendar, task.s, index)
          : task.s + index;
        const day = calendarCore ? calendarCore.workingDay(calendar, date) : true;
        if (day)
          available += people.reduce(
            (sum, person) => sum + Math.max(0, finite(task.h)) * person.share,
            0,
          );
      }
    }
    if (!available) return plannedHours > 0 ? null : 0;
    return Math.round((plannedHours / available) * 100);
  }

  function forecast(task, tasks) {
    if (!task || task.type === "mile") return null;
    if (task.type === "group") {
      const children = childrenOf(task, tasks);
      const values = children
        .map((child) => forecast(child, tasks))
        .filter((value) => value != null);
      return values.length
        ? values.reduce((total, value) => total + value, 0)
        : null;
    }
    const effort = normalizeEffort(task);
    if (!effort || effort.estimate == null) return planned(task, tasks);
    const spent = actual(task) || 0;
    const progress = Math.min(100, Math.max(0, finite(task.p)));
    if (progress > 0 && spent > 0) return Math.max(effort.estimate, spent * (100 / progress));
    return effort.estimate;
  }

  function formatEffort(value) {
    if (value == null || !Number.isFinite(Number(value))) return "—";
    return new Intl.NumberFormat("ru", { maximumFractionDigits: 2 }).format(
      Number(value),
    );
  }

  function durationFor(effortHours, dailyHours) {
    if (!(effortHours > 0) || !(dailyHours > 0)) return 1;
    return Math.max(1, Math.ceil(effortHours / dailyHours));
  }

  function cost(task, tasks) {
    if (!task || task.type === "mile") return null;
    if (task.type === "group") {
      const children = childrenOf(task, tasks).map((child) => cost(child, tasks));
      const present = children.filter((value) => value != null);
      return present.length
        ? present.reduce((total, value) => total + value, 0)
        : null;
    }
    const people = assignees(task);
    if (!people.length) return 0;
    const effort = normalizeEffort(task);
    if (effort && effort.estimate != null && effort.mode !== "fixed_duration") {
      const totalShare = people.reduce(
        (total, person) => total + person.share,
        0,
      );
      return totalShare
        ? people.reduce(
            (total, person) =>
              total +
              effort.estimate * (person.share / totalShare) * (person.rate || 0),
            0,
          )
        : 0;
    }
    const daily = Math.max(0, finite(task.h)),
      duration = Math.max(0, finite(task.n));
    return people.reduce(
      (total, person) =>
        total +
        duration * daily * person.share * (person.rate || 0),
      0,
    );
  }

  function rateFor(task, name) {
    const effort = normalizeEffort(task);
    const key = personKey(name);
    const person = effort
      ? effort.assignees.find((item) => personKey(item.name) === key)
      : null;
    return person ? person.rate || 0 : 0;
  }

  function actualCost(task, tasks) {
    if (!task || task.type === "mile") return null;
    if (task.type === "group") {
      const children = childrenOf(task, tasks).map((child) =>
        actualCost(child, tasks),
      );
      const present = children.filter((value) => value != null);
      return present.length
        ? present.reduce((total, value) => total + value, 0)
        : null;
    }
    return (Array.isArray(task.logs) ? task.logs : []).reduce((total, entry) => {
      const name = entry.assignee ?? task.a;
      const historical =
        task.rateHistory && typeof task.rateHistory === "object"
          ? task.rateHistory[personKey(name)]
          : null;
      const rate = Number.isFinite(entry.rate)
        ? entry.rate
        : Number.isFinite(historical)
          ? historical
          : rateFor(task, name);
      return total + Math.max(0, finite(entry.hours)) * Math.max(0, rate);
    }, 0);
  }

  globalThis.effortCore = {
    MODES,
    normalizeEffort,
    canonicalName,
    personKey,
    uniqueAssignees,
    assignees,
    estimate,
    actual,
    actualSum,
    planned,
    remaining,
    variance,
    loadPercent,
    forecast,
    formatEffort,
    durationFor,
    packageHours,
    cost,
    actualCost,
  };
})();
