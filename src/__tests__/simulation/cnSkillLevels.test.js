import {describe,it,expect} from 'vitest';
import catalog from '../../../fixtures/client-intake/cn-xiaoyu-parent-level-2160028.json';
import projectileCatalog from '../../../fixtures/client-intake/cn-xiaoyu-projectile-level-2160028.json';
import formula from '../../../fixtures/client-intake/cn-xiaoyu-first-hit-2160028.json';
import {resolveCnOwnedSkillLevel} from '../../simulation/mechanics/cnSkillLevels';
import {bindCnSkillDamagePacket} from '../../simulation/mechanics/cnSkillLevels';
import {createCnCombatTimelineAdapter} from '../../simulation/mechanics/cnCombatTimelineAdapter';
describe('CN owned skill and parent level binding',()=>{
  it('binds the formerly missing A3 projectile damage at all parent levels',()=>{
    const profiles=projectileCatalog.skills[0].effectiveDamageLevels;
    for(const profile of profiles) {
      const b=profile.bindings[0],[asset,localId]=b.sourceKey.split('|');
      const packet=bindCnSkillDamagePacket({actorId:'a',sourceIdentity:{asset,localId,skillId:10101003},
        damage:{useNativeSkillLevel:true,nativeFormula:formula.formulaProgram}},
      {catalog:projectileCatalog,ownedByActor:{a:{complete:true,levels:{10101001:profile.effectiveLevel}}}});
      expect(packet.damage.formulaParameters[0]).toBe([800,880,960,1040,1120,1200,1280,1360,1440,1520,1600,1680][profile.effectiveLevel-1]);
      expect(b.projectileOrigins[0]).toMatchObject({bulletId:101010003,branchIndex:0});
      expect(b.runtimeReady).toBe(false);
    }
  });
  it('prefers an owned child, falls back to its direct parent, then native level one',()=>{
    const run=levels=>resolveCnOwnedSkillLevel({skillId:10101002,parentSkillId:10101001,owned:{complete:true,levels}});
    expect(run({10101002:3,10101001:12})).toEqual({level:3,levelSourceSkillId:10101002});
    expect(run({10101001:12})).toEqual({level:12,levelSourceSkillId:10101001});
    expect(run({})).toEqual({level:1,levelSourceSkillId:null});
    expect(()=>resolveCnOwnedSkillLevel({skillId:1,parentSkillId:0,owned:{levels:{}}})).toThrow('complete');
  });
  it('binds A2 level twelve child overrides without manufacturing a skill_level row',()=>{
    const sourceKey=catalog.skills[0].effectiveDamageLevels[0].bindings.find(b=>b.elementId===101010084).sourceKey;
    const [asset,localId]=sourceKey.split('|');
    const scenario={actors:[{id:'a',characterId:101010}],actions:[{id:'a2',actorId:'a',type:'skill'}],enemy:{id:'e'},time:{durationMs:1000}};
    const packet={hitKey:'h',actorId:'a',actionId:'a2',targetId:'e',timeMs:200,sourceSequencePath:[0],
      sourceIdentity:{asset,localId,skillId:10101002},damage:{mode:'normal',useNativeSkillLevel:true,nativeFormula:formula.formulaProgram}};
    const contract={rulesetId:'cn-pc-0.3.0.6',build:'2160028',shieldPolicy:'none',packets:[packet],
      nativeSkillBindings:{catalog,ownedByActor:{a:{complete:true,levels:{10101001:12}}}}};
    const result=createCnCombatTimelineAdapter({scenario,contract});
    expect(result.packets[0].damage.formulaParameters[0]).toBe(4200);
    expect(result.packets[0].sourceIdentity).toMatchObject({skillId:10101002,skillLevel:12,levelSourceSkillId:10101001,overrideRowIds:[8652]});
    expect(packet.damage.formulaParameters).toBeUndefined();
    expect(catalog.skills[0].levels[0].sourceRow.level).toBe(1);
    packet.damage.formulaParameters=[1000];
    expect(()=>createCnCombatTimelineAdapter({scenario,contract})).toThrow('manual parameters');
  });
});
