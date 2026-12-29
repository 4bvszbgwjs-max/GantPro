const assert = require("node:assert/strict");

require("../src/cloud-core.js");

const { cloudCore } = globalThis;

assert.equal(
  cloudCore.classifyError({ status: 503, message: "Project is paused" }),
  "paused",
  "paused Supabase must be recognized",
);
assert.equal(
  cloudCore.classifyError({ status: 0, message: "Failed to fetch" }),
  "network",
  "network failure must be recognized",
);
assert.equal(
  cloudCore.classifyError({ status: 401, message: "Invalid session" }),
  "auth",
  "auth failure must be recognized",
);
assert.equal(
  cloudCore.classifyError({ status: 500, message: "Internal error" }),
  "network",
  "server failure must remain retryable",
);

assert.equal(
  cloudCore.canWrite({
    session: {},
    state: "ready",
    recoveryIncomplete: false,
    recoveryUnrecoverable: false,
    conflict: false,
  }),
  true,
  "ready cloud must allow writes",
);
for (const state of ["paused", "recovery", "network", "auth", "conflict"]) {
  assert.equal(
    cloudCore.canWrite({ session: {}, state }),
    false,
    "cloud state " + state + " must block writes",
  );
}
assert.equal(
  cloudCore.canWrite({
    session: {},
    state: "ready",
    recoveryIncomplete: true,
  }),
  false,
  "incomplete recovery must block writes",
);
assert.equal(
  cloudCore.canWrite({
    session: {},
    state: "ready",
    recoveryUnrecoverable: true,
  }),
  false,
  "unrecoverable workspace must block writes",
);

console.log("cloud-core: ok");
