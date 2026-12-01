import { describe,it,expect } from 'vitest';
import catalog from '../../data/generated/cn-equipment-catalog.json';
import { resolveNativeEquipment } from '../../domain/nativeEquipment';
import { compileCnEquipmentPanel } from '../../simulation/mechanics/verifiedCombatStaticProperties';
import { createWorkbenchProject,DEFAULT_WORKBENCH_SELECTION,getWorkbenchGameData } from '../../domain/workbenchProjectFactory';
import { compileProject } from '../../simulation/compiler/compileProject';
import { simulateScenario } from '../../simulation/engine/simulateScenario';
const item=catalog.tables.accessory[0];
const selection=(quality=0)=>({id:item.id,level:0,quality,grade:0});
describe('current CN equipment enhancement and quality',()=>{
  it('applies quality as an additive multiplier and retains fractional attributes',()=>{
    const base=resolveNativeEquipment({catalog,selections:[selection()]});
    const quality=resolveNativeEquipment({catalog,selections:[selection(1)]});
    const top=resolveNativeEquipment({catalog,selections:[selection(5)]});
    expect(quality.items[0].factor).toBeCloseTo(1.6,6);
    for(const a of base.attributes) {
      expect(top.attributes.find(b=>b.id===a.id).value).toBe(a.value*2);
      expect(quality.attributes.find(b=>b.id===a.id).value).toBeCloseTo(a.value*1.6,3);
    }
  });
  it('uses current table limits for every equipment ID and rejects invalid selections',()=>{
    for(const equipment of catalog.tables.accessory) {
      const level=Math.max(...catalog.tables.accessory_level.filter(r=>r.accessoryId===equipment.id).map(r=>r.level));
      expect(resolveNativeEquipment({catalog,selections:[{id:equipment.id,level,quality:5,grade:0}]}).mainAttributesReady).toBe(true);
      expect(()=>resolveNativeEquipment({catalog,selections:[{id:equipment.id,level:level+1,quality:5,grade:0}]})).toThrow();
    }
    expect(()=>resolveNativeEquipment({catalog,selections:[selection(),selection()]})).toThrow('槽位');
    expect(()=>resolveNativeEquipment({catalog,selections:[selection(6)]})).toThrow('品质');
    expect(()=>resolveNativeEquipment({catalog,selections:[{...selection(),grade:7}]})).toThrow('上限');
  });
  it('applies grade attributes at the merged entry level and keeps dynamic skills explicit',()=>{
    const result=resolveNativeEquipment({catalog,selections:[{...selection(),grade:1}]});
    expect(result.items[0].skillEntries.some(e=>!e.locked)).toBe(true);
    expect(result.complete).toBe(true);
    expect(result.attributes.find(a=>a.id===2003).value).toBe(30);
    const merged=resolveNativeEquipment({catalog,selections:[{...selection(),grade:1}],additionalSkillEntries:[{skillEntryId:1003,level:1}]});
    expect(merged.mergedSkillEntries[0].level).toBe(2);
    expect(merged.attributes.find(a=>a.id===2003).value).toBe(40);
    expect(()=>compileCnEquipmentPanel({catalog,selections:[{...selection(),grade:1}],baseAttributes:[{id:1,value:1000}],
      additionalSkillEntries:[{skillEntryId:1003,level:100}]})).toThrow('grade skills');
  });
  it('executes every current two-piece static set and leaves four-piece triggers pending',()=>{
    for(const set of catalog.tables.accessory_set) {
      const seen=new Set();
      const selections=catalog.tables.accessory.filter(a=>a.setId===set.id&&!seen.has(a.type)&&seen.add(a.type))
        .map(a=>({id:a.id,level:0,quality:0,grade:0}));
      const result=resolveNativeEquipment({catalog,selections:selections.slice(0,2)});
      expect(result.complete).toBe(true);
      expect(result.setActivations).toHaveLength(1);
      expect(result.setActivations[0]).toMatchObject({pieces:2,level:1,dynamic:false});
      expect(result.setActivations[0].attributes.length).toBeGreaterThan(0);
      const four=resolveNativeEquipment({catalog,selections});
      expect(four.complete).toBe(false);
      expect(four.setActivations.some(a=>a.pieces===4&&a.dynamic)).toBe(true);
    }
  });
  it('feeds set mastery into actual overlimit settlement',()=>{
    const project=createWorkbenchProject(DEFAULT_WORKBENCH_SELECTION);
    const s=compileProject(project,getWorkbenchGameData());s.enemy.stats={...s.enemy.stats,maxHp:10000};s.enemy.hpMultiplier=1;
    const action=s.actions.find(a=>a.type==='skill'),actor=s.actors.find(a=>a.id===action.actorId);
    actor.loadout.nativeEquipment=[1370111,1370211].map(id=>({id,level:0,quality:0,grade:0}));
    const result=simulateScenario(s,{cnCombatContract:{rulesetId:'cn-pc-0.3.0.6',build:'2160028',shieldPolicy:'none',scheduling:'native-packets',
      nativeEquipment:{catalog,baseAttributesByActor:{[actor.id]:[{id:1,value:1000}]}},packets:[{
        hitKey:'set-hit',timeMs:100,actionId:action.id,actorId:actor.id,targetId:s.enemy.id,
        sourceIdentity:{asset:'test/current/overlimit.asset',localId:'0'},
        damage:{mode:'overlimit',attackSource:'native-equipment-panel',attackRatioBasisPoints:10000,
          attackerLevel:50,targetDefense:500,mastery:0,masteryCriticalChance:0,criticalRandom:1},
      }]}});
    expect(result.summary.totalRawDamage).toBe(2250);
  });
  it('preserves native selection through project creation and uses it for explicit CN damage',()=>{
    const characterId=DEFAULT_WORKBENCH_SELECTION.characterId;
    const chosen={...selection(5),level:Math.max(...catalog.tables.accessory_level.filter(r=>r.accessoryId===item.id).map(r=>r.level))};
    const project=createWorkbenchProject(DEFAULT_WORKBENCH_SELECTION,{actorConfigs:[{
      characterId,loadout:{nativeEquipment:[chosen]},
    }]});
    const actor=project.actors.find(a=>a.characterId===characterId);
    expect(actor.loadout.nativeEquipment).toEqual([chosen]);
    const scenario=compileProject(JSON.parse(JSON.stringify(project)),getWorkbenchGameData());
    scenario.enemy.stats={...scenario.enemy.stats,maxHp:10000};scenario.enemy.hpMultiplier=1;
    const action=scenario.actions.find(a=>a.actorId===actor.id&&a.type==='skill');
    const panel=compileCnEquipmentPanel({baseAttributes:[{id:1,value:1000}],selections:[chosen],catalog});
    const result=simulateScenario(scenario,{cnCombatContract:{rulesetId:'cn-pc-0.3.0.6',build:'2160028',shieldPolicy:'none',scheduling:'native-packets',
      nativeEquipment:{catalog,baseAttributesByActor:{[actor.id]:[{id:1,value:1000}]}},packets:[{
        hitKey:'equipment-hit',timeMs:100,actionId:action.id,actorId:actor.id,targetId:scenario.enemy.id,
        sourceIdentity:{asset:'test/current/damage.asset',localId:'0'},
        damage:{mode:'normal',attackSource:'native-equipment-panel',attackRatioBasisPoints:10000,attackerLevel:50,targetDefense:0,critical:false},
      }]}});
    expect(result.summary.totalRawDamage).toBe(Math.round(panel.core.ATK.effectiveValue));
    expect(result.summary.totalRawDamage).toBe(1064);
    expect(result.cnEquipmentPanels[actor.id].equipment.items[0].selection.quality).toBe(5);
  });
  it('retains current levels above the historical +9 limit when saved',()=>{
    const row=catalog.tables.accessory_level.find(r=>r.level===15&&catalog.tables.accessory.some(a=>a.id===r.accessoryId));
    const chosen={id:row.accessoryId,level:15,quality:5,grade:0};
    const project=createWorkbenchProject(DEFAULT_WORKBENCH_SELECTION,{actorConfigs:[{
      characterId:DEFAULT_WORKBENCH_SELECTION.characterId,loadout:{nativeEquipment:[chosen]},
    }]});
    expect(project.actors.find(a=>a.characterId===DEFAULT_WORKBENCH_SELECTION.characterId).loadout.nativeEquipment).toEqual([chosen]);
  });
});
