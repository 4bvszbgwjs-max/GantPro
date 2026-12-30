/* GantPro cloud state and write-safety primitives. */
globalThis.cloudCore = (() => {
  const STATES = ["auth", "ready", "paused", "network", "recovery", "conflict"];

  function textOf(error) {
    if (!error) return "";
    return [
      error.message,
      error.code,
      error.error,
      error.details,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
  }

  function classifyError(error) {
    const status = Number(error?.status);
    const text = textOf(error);
    if (
      /paused|inactive|project is paused|project.*inactive|supabase.*paused/i.test(
        text,
      )
    )
      return "paused";
    if (status === 503) return "network";
    if (
      status === 401 ||
      status === 403 ||
      /invalid.*session|token.*expired|jwt|unauthorized/i.test(text)
    )
      return "auth";
    if (
      status === 0 ||
      status === 429 ||
      status >= 500 ||
      error?.network === true ||
      error?.name === "TimeoutError" ||
      /timeout|network|fetch|load failed|сет/i.test(text)
    )
      return "network";
    return "error";
  }

  function classifyResponse(status, payload) {
    return classifyError({
      status,
      message: payload?.msg || payload?.message || "",
      code: payload?.code || "",
      error: payload?.error || "",
    });
  }

  function canWrite({
    session = null,
    state = "ready",
    recoveryIncomplete = false,
    recoveryUnrecoverable = false,
    conflict = false,
  } = {}) {
    return Boolean(
      session &&
        state === "ready" &&
        !recoveryIncomplete &&
        !recoveryUnrecoverable &&
        !conflict,
    );
  }

  function stateLabel(state) {
    if (state === "paused") return "Supabase приостановлен · локальный режим";
    if (state === "network") return "Нет связи с Supabase · локальный режим";
    if (state === "auth") return "Требуется вход в Supabase";
    if (state === "recovery") return "Требуется восстановление облачных данных";
    if (state === "conflict") return "Конфликт облачной версии";
    return "Supabase";
  }

  return {
    STATES,
    classifyError,
    classifyResponse,
    canWrite,
    stateLabel,
  };
})();
