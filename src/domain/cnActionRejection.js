export const CN_EDIT_SETTLEMENT_POLICY = 'edit-partial-v1';

// Keep the strict exception and message. The editor reads the additional
// facts only when they identify a submitted semantic input.
export function cnActionRejection(message, actionId, code, facts = {}) {
  const error = new Error(message);
  if (typeof actionId !== 'string' || !actionId) return error;
  const {relatedActionIds = [], ...rest} = facts;
  Object.defineProperty(error, 'cnActionRejection', {
    value: Object.freeze({
      actionId, rootActionId: actionId, code, ...rest,
      relatedActionIds: Object.freeze([...new Set(relatedActionIds.filter(Boolean))]),
    }),
  });
  return error;
}
