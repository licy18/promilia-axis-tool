// Native damage elements on Chiyo (104001) timelineGroupIndex === 1 (Ghost Hand follow-ups).
// Disjoint from timelineGroupIndex === 0 sword hits across 10400103/04/05/11.
export const CN_CHIYO_GHOST_HAND_DAMAGE_ELEMENT_IDS = Object.freeze(new Set([
  104001489, 104001559, 104001561,
  104001576, 104001577, 104001586,
  104001587, 104001588, 104001589,
  104001590, 104001591, 104001592,
  104001608, 104001609, 104001610,
  104001611, 104001612, 104001613,
  104001614, 104001615, 104001622,
  104001624, 104001625,
]));

const ELEMENT_ASSET_ID_RE = /(?:^|\/)ast_(\d+)\.asset(?:\|\d+)?$/;

export function extractCnSourceIdentityElementId(sourceIdentity) {
  if (!sourceIdentity || typeof sourceIdentity !== 'object') return null;
  if (Number.isSafeInteger(sourceIdentity.elementConfigId)) return sourceIdentity.elementConfigId;
  const raw = typeof sourceIdentity.asset === 'string'
    ? sourceIdentity.asset
    : (typeof sourceIdentity.sourceIdentity === 'string' ? sourceIdentity.sourceIdentity : '');
  const match = ELEMENT_ASSET_ID_RE.exec(raw);
  return match ? Number(match[1]) : null;
}

export function resolveCnSpecialHitLabel(sourceIdentity) {
  const elementId = extractCnSourceIdentityElementId(sourceIdentity);
  if (elementId != null && CN_CHIYO_GHOST_HAND_DAMAGE_ELEMENT_IDS.has(elementId)) {
    return '鬼手协同';
  }
  return null;
}

export function formatCnSkillNameWithHitLabel(baseName, hitLabel) {
  const cleanLabel = typeof hitLabel === 'string' ? hitLabel.trim() : '';
  const cleanBase = typeof baseName === 'string' ? baseName.trim() : '';
  if (!cleanLabel) return cleanBase;
  if (!cleanBase) return cleanLabel;
  return cleanBase.includes(cleanLabel) ? cleanBase : `${cleanBase} · ${cleanLabel}`;
}
