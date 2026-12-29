/* GantPro storage helpers: workspace normalization and team merge policy. */
globalThis.salvageProjects = function salvageProjects(projects, validate) {
  const valid = [],
    dropped = [];
  (Array.isArray(projects) ? projects : []).forEach((project, index) => {
    try {
      validate(project);
      valid.push(project);
    } catch (error) {
      dropped.push({
        index,
        name:
          typeof project?.name === "string" && project.name.trim()
            ? project.name.trim().slice(0, 200)
            : "Без названия",
        error: error.message || "некорректные данные",
      });
    }
  });
  return { projects: valid, dropped };
};

globalThis.normalizeWorkspace = function normalizeWorkspace(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    throw Error("Некорректные данные рабочего пространства");
  const workspace = copy(raw);
  if (!Array.isArray(workspace.projects) || !workspace.projects.length)
    throw Error("В рабочем пространстве нет проектов");
  if (
    !Number.isInteger(workspace.i) ||
    !workspace.projects[workspace.i]
  )
    workspace.i = 0;
  for (const project of workspace.projects) {
    if (typeof project?.name === "string")
      project.name = project.name.trim().slice(0, 200) || "Проект";
  }
  validateWorkspace(workspace);
  return workspace;
};

globalThis.mergeTeamState = function mergeTeamState(
  remoteTeam,
  draftTeam,
  choices = {},
) {
  const remote =
      remoteTeam && typeof remoteTeam === "object" ? remoteTeam : {},
    draft = draftTeam && typeof draftTeam === "object" ? draftTeam : {},
    absences = new Map(),
    capacity = new Map(),
    remoteAbsences = new Map(
      (Array.isArray(remote.absences) ? remote.absences : []).map((item) => [
        item.id,
        item,
      ]),
    ),
    draftAbsences = new Map(
      (Array.isArray(draft.absences) ? draft.absences : []).map((item) => [
        item.id,
        item,
      ]),
    );
  for (const id of new Set([
    ...remoteAbsences.keys(),
    ...draftAbsences.keys(),
  ])) {
    const choice = choices["absence:" + id],
      chosen =
        choice === "draft"
          ? draftAbsences.get(id)
          : choice === "remote"
            ? remoteAbsences.get(id)
            : remoteAbsences.get(id) || draftAbsences.get(id);
    if (chosen) absences.set(id, copy(chosen));
  }
  const remoteCapacity = new Map(
      (Array.isArray(remote.capacity) ? remote.capacity : []).map((item) => [
        item.name,
        item,
      ]),
    ),
    draftCapacity = new Map(
      (Array.isArray(draft.capacity) ? draft.capacity : []).map((item) => [
        item.name,
        item,
      ]),
    );
  for (const name of new Set([
    ...remoteCapacity.keys(),
    ...draftCapacity.keys(),
  ])) {
    const remoteItem = remoteCapacity.get(name),
      draftItem = draftCapacity.get(name),
      choice = choices["capacity:" + name],
      chosen =
        choice === "draft"
          ? draftItem
          : choice === "remote"
            ? remoteItem
            : remoteItem || draftItem;
    if (chosen) capacity.set(name, copy(chosen));
  }
  return {
    absences: [...absences.values()],
    capacity: [...capacity.values()],
    calendar: copy(
      choices.calendar === "draft"
        ? draft.calendar
        : remote.calendar || draft.calendar || null,
    ),
  };
};
