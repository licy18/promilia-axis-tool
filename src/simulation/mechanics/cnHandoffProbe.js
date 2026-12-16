let successorId = null;

// A synchronous, local replay scope. Nothing in a project or simulation
// option can activate it, and callers must append a fresh successor ID.
export function withCnHandoffProbe(actionId, replay) {
  const previous = successorId;
  successorId = actionId;
  try {
    return replay();
  } finally {
    successorId = previous;
  }
}

export function isCnHandoffProbeInput(actionId) {
  return successorId !== null && actionId === successorId;
}
