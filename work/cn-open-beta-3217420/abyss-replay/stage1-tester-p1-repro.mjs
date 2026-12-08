// Stage-1 tester read-only diagnostic: does a 407 consume window without native
// verify_info.source_id still let a foreign-packet 796 damage leaf read its count?
// Writes nothing. Prints one JSON line per scenario.
import { createServer } from 'vite';

const vite = await createServer({
  mode: 'cn-boss-public-beta', appType: 'custom',
  server: { middlewareMode: true, hmr: false, watch: null, ws: false },
});

const buff = (sequence, sourceLine, targetId, instanceId, buffId, op, layer, extra = {}) => {
  const { axisMs = sequence * 20, fromType, fromParams, skillIndex, verifySourceId, sourceId = '1001', attackerId = '1001' } = extra;
  return {
    type: 'buff', targetId, attackerId, instanceId, buffId, axisMs, sequence, sourceLine,
    skillId: fromType === 1 ? fromParams : null,
    payload: {
      op,
      buff: {
        source_id: sourceId, attacker_id: attackerId, layer,
        ...(fromType != null ? { from_type: fromType } : {}),
        ...(fromParams != null ? { from_params: fromParams } : {}),
        ...(skillIndex != null ? { skill_index: skillIndex } : {}),
      },
      ...(verifySourceId != null ? { verify_info: { source_id: verifySourceId } } : {}),
    },
  };
};

const contact = ({ sequence, sourceLine, targetId, attackerId, instanceId, elementId, hpDamage, originLine }) => ({
  type: 'damage', targetId, attackerId, skillId: null, axisMs: sequence * 20, sequence, sourceLine, entryIndex: 0,
  hpDamage, hpAfter: 1000, hpLocked: false,
  damageElement: {
    instanceId, configurationId: elementId, criticalRollRaw: 9999,
    evidence: { damageElementConfigId: { observations: [{ source: { line: originLine } }] } },
  },
  payload: { is_break: false, real_damage: -hpDamage, dmg_inc_id: sequence },
});

const s21 = { fromType: 1, fromParams: 10101021, skillIndex: 2 };

// 407 opens on the consumer (line 10) and 750 loses 2 layers synchronously in the same
// packet. Then, in a *different* packet (line 40), a 796 damage leaf of the same skill
// arrives. Nothing ties the leaf to the 407 instance except the skill triple.
function buildRound({ openVerify, leafVerify, leafAxisMs = 1020 }) {
  return {
    combatants: [{ unitId: '1001', configurationId: 101010 }],
    companions: [],
    enemies: [{ unitId: '2001', maxHp: 50000 }],
    log: {
      events: [
        buff(1, 10, '1001', 'm750', 750, 1, 3, { axisMs: 1000, ...s21 }),
        buff(2, 10, '1001', 'c407_a', 407, 1, 1, { axisMs: 1000, ...s21, verifySourceId: openVerify }),
        buff(3, 10, '1001', 'm750', null, 3, 0, { axisMs: 1000 }),
        buff(4, 40, '2001', 'd796_foreign', 796, 1, 1, { axisMs: leafAxisMs, ...s21, verifySourceId: leafVerify }),
        contact({ sequence: 5, sourceLine: 41, originLine: 40, targetId: '2001', attackerId: '1001', instanceId: 'd796_foreign', elementId: 796, hpDamage: 435 }),
      ],
    },
  };
}

try {
  const { selectCnObservedAbyssContacts } = await vite.ssrLoadModule('/src/domain/cnObservedAbyssDamage.js');
  const target = { unitId: '2001', maxHp: 50000 };
  const scenarios = [
    { id: 'A-both-verify-missing', openVerify: undefined, leafVerify: undefined },
    { id: 'B-open-verify-missing-leaf-unrelated', openVerify: undefined, leafVerify: 888 },
    { id: 'C-both-verify-present-but-unrelated', openVerify: 101010210, leafVerify: 888 },
    { id: 'D-both-verify-present-and-equal', openVerify: 101010210, leafVerify: 101010210 },
    { id: 'E-same-verify-200ms', openVerify: 101010210, leafVerify: 101010210, leafAxisMs: 1200 },
    { id: 'F-same-verify-210ms', openVerify: 101010210, leafVerify: 101010210, leafAxisMs: 1210 },
    { id: 'G-both-missing-210ms', openVerify: undefined, leafVerify: undefined, leafAxisMs: 1210 },
  ];
  for (const scenario of scenarios) {
    const round = buildRound(scenario);
    const contacts = selectCnObservedAbyssContacts(round, target);
    const leaf = contacts.find(row => row.elementId === 796) ?? null;
    console.log(JSON.stringify({
      scenario: scenario.id,
      leafFound: Boolean(leaf),
      sourceConsumePackCounts: leaf?.sourceConsumePackCounts ?? null,
      bound: Boolean(leaf?.sourceConsumePackCounts && Object.keys(leaf.sourceConsumePackCounts).length),
    }));
  }
} finally {
  await vite.close();
}
