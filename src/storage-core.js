/* GantPro storage helpers: workspace normalization and team merge policy. */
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

globalThis.mergeTeamState = function mergeTeamState(remoteTeam, draftTeam) {
  const remote =
      remoteTeam && typeof remoteTeam === "object" ? remoteTeam : {},
    draft = draftTeam && typeof draftTeam === "object" ? draftTeam : {},
    absences = new Map(),
    capacity = new Map();
  for (const item of [
    ...(Array.isArray(draft.absences) ? draft.absences : []),
    ...(Array.isArray(remote.absences) ? remote.absences : []),
  ]) {
    if (item?.id) absences.set(item.id, copy(item));
  }
  for (const item of [
    ...(Array.isArray(draft.capacity) ? draft.capacity : []),
    ...(Array.isArray(remote.capacity) ? remote.capacity : []),
  ]) {
    if (item?.name) capacity.set(item.name, copy(item));
  }
  return {
    absences: [...absences.values()],
    capacity: [...capacity.values()],
    calendar: copy(draft.calendar || remote.calendar || null),
  };
};
