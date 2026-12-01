import {it,expect} from 'vitest';
import {createCnCharacterSourceInput} from '../../domain/cnCharacterSourceInput';
import {calculateCnDamage} from '../../simulation/mechanics/cnCombatCalculations';

function source(){
  const identity='cn-pc-current-reference';
  return {bundle:{kind:'cn-hero-intake-bundle',ownerKey:'hero:42',hero:{id:42},build:'2160028',sourceSnapshotId:identity,rulesetId:'cn-pc-0.3.0.6',
      skills:[{skillId:100,levels:[{sourceRow:{level:1},controlId:999}]}]},
    programs:{ownerKey:'hero:42',sourceSnapshotId:identity,programs:[{controlId:999,formIndex:0,instructions:[]}]},objects:[],
    formulas:[{id:1,nativeProgram:{id:1,formula:[{elementType:4}]}}],
    roster:{sourceSnapshotId:identity,mechanicsBuild:'2160028',dataBuild:'current',packageBuilds:{},characters:[{characterId:42,name:'原生角色',
      skillSystem:[100,101,102,103,104,105],actions:[{skillId:100}],secondPassive:{policy:'uniformly-unwired',skillId:105}}]},
    actions:[{id:'A',skillId:100,startMs:0}]};
}

it('resolves different public skill and control identities without deriving either from the character id',()=>{
  const input=createCnCharacterSourceInput(source());
  expect(input.project.actors[0].characterId).toBe(42);
  expect(input.cnCombatContract.automaticActionPrograms.templates[0]).toMatchObject({skillId:100,program:{controlId:999}});
  expect(input.cnCombatContract.targetInjections.formulas[0]).toMatchObject({id:1,build:'2160028',formula:[{elementType:4}]});
  expect(input.project.actors[0].nativeOwnedSkills.levels).not.toHaveProperty('105');
});
it('keeps all ten native elemental selectors when resistance table rows leave elementType at zero',()=>{
  const raw=source();raw.sourceTables={battle_info:Array.from({length:20},(_,i)=>({attrVal:51+i,elementType:i<10?i:0}))};
  const ids=createCnCharacterSourceInput(raw).cnCombatContract.elementPropertyIds;
  expect(Object.keys(ids)).toHaveLength(20);
  expect(ids).toMatchObject({'element-up:wind':53,'element-down:wind':63,'element-down:none':61,'element-down:dark':70});
});
it('rejects wrong owners, source versions and out-of-scene inputs instead of substituting a known character',()=>{
  const wrong=source();wrong.programs.ownerKey='hero:43';expect(()=>createCnCharacterSourceInput(wrong)).toThrow('不匹配');
  const mixed=source();mixed.bundle.sourceSnapshotId='old';expect(()=>createCnCharacterSourceInput(mixed)).toThrow('不匹配');
  const unknown=source();unknown.actions[0].skillId=105;expect(()=>createCnCharacterSourceInput(unknown)).toThrow('动作必须');
});
it('supplies an explicit overlimit reference sample that the shared formula can actually calculate',()=>{
  const input=createCnCharacterSourceInput(source()),damage=input.cnCombatContract.targetInjections.contextsByActor['actor-42'].damage;
  expect(calculateCnDamage({...damage,mode:'overlimit',baseDamage:400}).value).toBe(800);
  expect(input.project.metadata.masteryCriticalRandom).toBe('declared-sample-one-reference-not-client-rng');
});
it('keeps source backup availability separate from public admission and the disabled second passive',()=>{
  const input=source();input.bundle.hero.backupSkillList='110|111|105';
  input.bundle.controls=[{skillId:999},{skillId:110},{skillId:105},{skillId:120}];
  input.bundle.skills.push({skillId:110,levels:[{sourceRow:{level:1},controlId:110}]},
    {skillId:111,levels:[{sourceRow:{level:1,subSkillId:999},controlId:111}]},
    {skillId:105,levels:[{sourceRow:{level:1},controlId:105}]},{skillId:120,levels:[{sourceRow:{level:1},controlId:120}]});
  const compiled=createCnCharacterSourceInput(input),availability=compiled.cnCombatContract.actionLayerBindings.skillAvailabilityByActor['actor-42'];
  expect(availability[110]).toBe(true);expect(availability[111]).toBe(false);expect(availability[105]).toBe(false);expect(availability[120]).toBe(false);
  input.actions[0].skillId=110;expect(()=>createCnCharacterSourceInput(input)).toThrow('动作必须');
});
it('includes the explicitly preloaded first passive in the native skill map while leaving the second unwired',()=>{
  const input=source();input.baseline={firstPassiveStartup:1};input.bundle.hero.passiveSkillList='104|105';
  input.bundle.skills.push({skillId:104,levels:[{sourceRow:{level:1},controlId:104}]});
  input.programs.programs.push({controlId:104,formIndex:0,instructions:[]});
  input.sourceTables={skillsub_logic:[{skillId:104,skillLogicType:1,skillValidityCondition:'0'}]};
  const result=createCnCharacterSourceInput(input);
  expect(result.cnCombatContract.actionLayerBindings.skillAvailabilityByActor['actor-42'][104]).toBe(true);
  expect(result.project.actors[0].nativeOwnedSkills.levels[104]).toBe(1);
  expect(result.cnCombatContract.actionLayerBindings.skillAvailabilityByActor['actor-42'][105]).toBeUndefined();
});
