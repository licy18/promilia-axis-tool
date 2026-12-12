export function normalizeCnSearchActions(actions) {
  return actions.map(action => typeof action?.id === 'string' && action.id !== action.id.trim()
    ? { ...action, id: action.id.trim() } : action);
}

export function findCnSearchActionIdentityIssue(actions) {
  const seen = new Set();
  for (const action of actions) {
    if (typeof action?.id !== 'string' || !action.id) return '搜轴动作必须有非空字符串 ID';
    if (seen.has(action.id)) return `搜轴动作 ID 重复：${action.id}`;
    seen.add(action.id);
  }
  for (const action of actions.filter(row => row.type === 'switch')) {
    for (const phase of ['enter', 'exit']) {
      const derived = `${action.id}:${phase}`;
      if (seen.has(derived)) return `搜轴动作 ID 与切人派生冲突：${derived}`;
    }
  }
  return null;
}
