import { describe, it, expect } from 'vitest';
import { parseCnOfficialBattleLog } from '../../domain/cnOfficialBattleLog';

const report = () => ({ format: 'promilia-battle-recovery', schemaVersion: 1, complete: false,
  battle: { mode: 'recording', name: '野外录制', dungeonId: null, stageId: null },
  recording: { id: 'test', startOffset: 10, endOffset: 100 },
  configurationSnapshot: { participants: [{ unitId: '1', kind: 'hero', configurationId: 101010 } ] },
  timeline: [{ kind: 'CSSkillStart', source: { line: 1, direction: 'c2s' }, captureOffsetMs: 0,
    data: { unit_id: '1', skill: { skill_id: 10101001 } } }] });
describe('desktop battle recording import', () => {
  it('accepts bounded manual/partial recordings without inventing dungeon IDs', () => {
    const log = parseCnOfficialBattleLog(JSON.stringify(report()));
    expect(log.battle.dungeonId).toBeNull();
    expect(log.events[0].type).toBe('cast-start');
    expect(log.source.complete).toBe(false);
  });
  it('still rejects missing, empty and reversed recording boundaries', () => {
    for (const recording of [undefined, { id: 'x', startOffset: 0, endOffset: 0 }, { id: 'x', startOffset: 10, endOffset: 1 }]) {
      expect(() => parseCnOfficialBattleLog(JSON.stringify({ ...report(), recording }))).toThrow();
    }
  });
});
