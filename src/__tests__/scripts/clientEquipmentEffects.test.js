import {it,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,readFileSync,rmSync,realpathSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve,sep} from 'node:path';
import source from '../../../fixtures/client-intake/cn-loadout-element-id-condition-2302423.json';
import persistentSource from '../../../fixtures/client-intake/cn-persistent-soul-properties-2451868.json';
import afterSkillSource from '../../../fixtures/client-intake/cn-after-skill-souls-2451868.json';
import kitchenSource from '../../../fixtures/client-intake/cn-kitchen-soul-2451868.json';
import entryBuffSource from '../../../fixtures/client-intake/cn-entry-buff-soul-2451868.json';
import kungfuSource from '../../../fixtures/client-intake/cn-kungfu-soul-2451868.json';
import commonStacks from '../../../fixtures/client-intake/cn-common-stack-2451868.json';
import canEatSource from '../../../fixtures/client-intake/cn-can-eat-soul-2451868.json';
import trainingSource from '../../../fixtures/client-intake/cn-training-soul-2451868.json';
import featherSource from '../../../fixtures/client-intake/cn-feather-soul-2451868.json';
import danceSource from '../../../fixtures/client-intake/cn-dance-soul-2451868.json';

const canEatInput=()=>({build:'2160028',sets:[{setId:null,skillId:1900120,objects:structuredClone(canEatSource.records)}]});
const trainingInput=()=>({build:'2160028',sets:[{setId:null,skillId:1901010,objects:structuredClone(trainingSource.records)}]});

const persistent=(objects,sourceExitReference=false)=>JSON.parse(execFileSync('python',['-c',
  'import importlib.util,json,sys; sys.dont_write_bytecode=True; s=importlib.util.spec_from_file_location("effects","scripts/client-equipment-effects.py"); m=importlib.util.module_from_spec(s); s.loader.exec_module(m); print(json.dumps(m.compile_persistent_properties(json.load(sys.stdin),source_exit_reference=sys.argv[1]=="1")))',sourceExitReference?'1':'0'],
  {cwd:process.cwd(),input:JSON.stringify(objects),encoding:'utf8',stdio:['pipe','pipe','pipe']}));

function compile(input,sourceExitReference=false) {
  const root=realpathSync(tmpdir()),directory=mkdtempSync(join(root,'azpr-loadout-condition-'));
  try {
    const from=join(directory,'source.json'),to=join(directory,'profile.json');
    writeFileSync(from,JSON.stringify(input));
    execFileSync('python',['scripts/client-equipment-effects.py','--source',from,'--out',to,...(sourceExitReference?['--source-exit-reference']:[])],{cwd:process.cwd(),stdio:'pipe'});
    return JSON.parse(readFileSync(to,'utf8')).sets[0];
  } finally {
    const target=resolve(directory);
    if(!target.startsWith(root+sep))throw new Error('Temporary test output escaped its root');
    rmSync(target,{recursive:true,force:true});
  }
}
it('requires a bound source-exit reference for both current Can Eat after-damage rules',()=>{
  expect(canEatSource.sourceBuild).toBe('2451868');const input=canEatInput();
  expect(compile(input).supported).toBe(false);
  const p=compile(input,true);expect(p.supported).toBe(true);expect(p.issues).toEqual([]);expect(p.rules).toHaveLength(2);
  expect(p.rules.map(r=>r.conditions.map(c=>[c.conditionParam1,c.conditionParam2]))).toEqual([[[11,2],[12,899]],[[11,2],[12,599]]]);
  for(const r of p.rules){expect(r.eventType).toBe(2);expect(r.effects).toHaveLength(1);
    expect(r.effects[0]).toMatchObject({elementId:19001108,targetType:0,durationMs:12000,clearType:74,stackMode:'replace',
      sourceClearPolicy:'source-owner-clear-flags-reference',modifiers:[{attributeId:222,bucket:'dynamicExtra',propertyTags:[]}]});}
});
it.each(['unknown-clear','other-receiver','inherit','snapshot','before-damage'])('does not widen the finite source-exit rule for %s',mode=>{
  const input=canEatInput(),leaf=input.sets[0].objects.find(o=>o.data.fields.elementConfigId===19001108),
    trigger=input.sets[0].objects.find(o=>o.data.fields.elementConfigId===19001201);
  if(mode==='unknown-clear')leaf.data.fields.clearType.rawValue=8;
  if(mode==='inherit')leaf.data.fields.inheritType.rawValue=1;
  if(mode==='snapshot')leaf.data.fields.snapshot=true;
  if(mode==='other-receiver')trigger.data.fields.triggerEffectList[0].fields.targetType.rawValue=15;
  if(mode==='before-damage')trigger.data.fields.triggerParam1=1;
  expect(compile(input,true).supported).toBe(false);
});
it('compiles the actual Flower damage-element ID condition without limiting it to AfterGetElement',()=>{
  expect(source.dataBuild).toBe('2302423');
  const p=compile(source);
  expect(p.supported).toBe(true);expect(p.issues).toEqual([]);
  expect(p.rules[0].eventType).toBe(1);
  expect(p.rules[0].conditions.map(c=>c.conditionParam2)).toEqual([796,997]);
  expect(p.rules[0].conditions.every(c=>c.eventElementSource==='damage-element')).toBe(true);
});
it('keeps the same element condition unsupported on skill-only trigger data',()=>{
  const invalid=structuredClone(source);invalid.sets[0].objects.find(o=>o.data.fields.elementConfigId===19005700).data.fields.triggerParam1=5;
  expect(compile(invalid)).toMatchObject({supported:false,issues:[{elementId:19005700,reason:'condition-semantics'}]});
});
it.each([1900660,1900480])('compiles current AfterSkill source %s with its actual skill tag and property semantics',entry=>{
  expect(afterSkillSource.sourceBuild).toBe('2451868');
  const keys=new Set(afterSkillSource.controls.find(c=>c.controlId===entry).objectKeys),
    objects=afterSkillSource.records.filter(o=>keys.has(`${o.source.assetPath}|${o.source.localId}`)),
    p=compile({build:'2160028',sets:[{setId:null,skillId:entry,objects}]});
  expect(p.supported).toBe(true);expect(p.issues).toEqual([]);expect(p.rules).toHaveLength(1);
  expect(p.rules[0]).toMatchObject({eventType:6,counterLimit:-1,conditions:[{conditionParam1:11,conditionParam2:entry===1900660?3:2}],
    effects:[{durationMs:entry===1900660?15000:5000,stackMode:entry===1900660?'replace':'stack',
      maxStacks:entry===1900660?1:4,modifiers:[{attributeId:entry===1900660?21:222,propertyTags:entry===1900660?[301]:[]}]}]});
});

it('compiles the complete current Kitchen mastery stack graph through BeforeSkill',()=>{
  expect(kitchenSource.sourceBuild).toBe('2451868');
  const objects=structuredClone(kitchenSource.records),
    source={build:'2160028',sets:[{setId:null,skillId:1900450,objects}]};
  const p=compile(source);
  expect(p).toMatchObject({supported:true,issues:[],rules:[{eventType:5,conditions:[{conditionParam1:11,conditionParam2:3}],
    effects:[{durationMs:12000,stackMode:'stack',maxStacks:3,modifiers:[{attributeId:229,bucket:'dynamicPercent',scaleWithStacks:true}]}]}]});
  // Other percentage-stack attributes still require their own consuming path.
  objects.find(o=>o.data.fields.elementConfigId===19004501).data.fields.attributeID.rawValue=3;
  expect(compile(source)).toMatchObject({supported:false,issues:[{elementId:19004501,reason:'property-formula-or-conditions'}]});
});

it('retains the current entry Buff parent and permanent child as one native graph',()=>{
  expect(entryBuffSource.sourceBuild).toBe('2451868');
  const input={build:'2160028',sets:[{setId:null,skillId:1900110,objects:entryBuffSource.records}]},p=compile(input);
  expect(p).toMatchObject({supported:true,issues:[],nativeOwnedBuff:{policy:'source-self-owned-buff-before-skill-reference'},
    rules:[{eventType:5,conditions:[{conditionParam1:11,conditionParam2:22}],effects:[{kind:'native-owned-buff',elementId:19001001,
      durationMs:6000,children:[{elementId:19001002,durationMs:null,modifiers:[{attributeId:222,propertyTags:[301]}]}]}]}]});
  expect(p.nativeOwnedBuff.elementSources).toHaveLength(3);
});
it('retains the actual Training after-damage graph, unused checker field and native count policy',()=>{
  expect(trainingSource.sourceBuild).toBe('2451868');
  const p=compile(trainingInput());
  expect(p).toMatchObject({supported:true,issues:[],nativeOwnedBuff:{policy:'source-self-owned-buff-after-damage-reference'},
    rules:[{eventType:2,counterLimit:-1,conditions:[{conditionParam1:8,conditionParam2:38,conditionParam3:8}],
      effects:[{kind:'native-owned-buff',elementId:19010105,durationMs:5000,clearType:0,
        children:[{elementId:19010102,durationMs:null,clearType:0,frequency:9999,frequencyType:0,
          countEventPolicy:'native-combat-events-only-reference',modifiers:[{attributeId:54,bucket:'dynamicExtra',propertyTags:[]}]}]}]}]});
  expect(p.nativeOwnedBuff.elementSources).toHaveLength(3);
  const input=trainingInput();input.sets[0].objects.find(o=>o.source.type==='ConfigTTriggerElementParams')
    .data.fields.triggerConditionList[0].fields.conditionParam3=123;
  // Current CheckElementTypeChecker reads param2 only, not this serialized field.
  expect(compile(input).supported).toBe(true);
});
it('binds both current Feather before-damage conditions to their real external Self stacks',()=>{
  expect(featherSource.sourceBuild).toBe('2451868');
  const formula=featherSource.profiles[0].rules[0].conditions.find(c=>c.nativeFormula).nativeFormula,
    input={build:'2160028',formulaPrograms:{1007:formula},sets:[{setId:null,skillId:1900650,objects:featherSource.records}]};
  expect(compile(input).supported).toBe(false);
  const p=compile({...input,nativeOwnerElementDefinitions:commonStacks.objects});
  expect(p.supported).toBe(true);expect(p.issues).toEqual([]);expect(p.rules).toHaveLength(2);
  expect(p.rules.map(r=>r.conditions.find(c=>c.nativeOwnerQueries).nativeOwnerQueries['9'].elementId)).toEqual([950,850]);
  for(const r of p.rules)expect(r).toMatchObject({eventType:1,conditions:[{conditionParam1:11,conditionParam2:2},{conditionParam1:10000}],
    effects:[{elementId:19006502,targetType:0,durationMs:50,clearType:0,stackMode:'stack',maxStacks:1,
      modifiers:[{attributeId:59,bucket:'dynamicExtra',valueRaw:610}]}]});
  // The bare leaf is 6.1%; actual tier one must use the skill override (24%).
  expect(featherSource.profiles[0].rules[0].effects[0].modifiers[0].valueRaw).toBe(2400);
});
it('compiles the complete current Dance ATK and recipient healing pair without dropping the heal override',()=>{
  expect(danceSource.sourceBuild).toBe('2451868');
  const p=compile({build:'2160028',sets:[{setId:null,skillId:1901080,objects:danceSource.records}]});
  expect(p).toMatchObject({supported:true,issues:[],rules:[{eventType:5,conditionMode:1,
    conditions:[{conditionParam1:11,conditionParam2:22},{conditionParam1:11,conditionParam2:8}],effects:[
      {elementId:19010802,targetType:15,durationMs:24000,modifiers:[{attributeId:1,bucket:'dynamicPercent',valueRaw:1000}]},
      {kind:'native-heal',elementId:19010803,targetType:15,formulaId:108}]}]});
  expect(p.rules[0].effects[1].formulaParameters[0]).toBe(1000);
  // Both bare defaults differ from tier one. Native execution binds these rows.
  expect(danceSource.profiles[0].rules[0].effects[0].modifiers[0].valueRaw).toBe(800);
  expect(danceSource.profiles[0].rules[0].effects[1].formulaParameters[0]).toBe(300);
});
it.each(['damage-type','source-formula','snapshot','receiver','resource-recovery'])('keeps an altered Dance healing graph unsupported: %s',mode=>{
  const objects=structuredClone(danceSource.records),heal=objects.find(o=>o.source.type==='ConfigTDamageElementParams').data.fields,
    root=objects.find(o=>o.source.type==='ConfigTTriggerElementParams').data.fields;
  if(mode==='damage-type')heal.damageType.rawValue=6;
  if(mode==='source-formula')heal.formulaParams.fields.function_2=103;
  if(mode==='snapshot')heal.snapshot=true;
  if(mode==='receiver')root.triggerEffectList[1].fields.targetType.rawValue=1;
  if(mode==='resource-recovery')heal.recoverSP=10;
  expect(compile({build:'2160028',sets:[{setId:null,skillId:1901080,objects}]}).supported).toBe(false);
});
it.each(['condition','count-event','parent-clear','child-clear','parent-target','child-time','inherit','snapshot','extra-child'])
 ('does not widen the Training native graph for %s',mode=>{
  const input=trainingInput(),objects=input.sets[0].objects,
    t=objects.find(o=>o.source.type==='ConfigTTriggerElementParams').data.fields,
    b=objects.find(o=>o.source.type==='ConfigTBuffElementParams').data.fields,
    c=objects.find(o=>o.source.type==='ConfigTChangePropertyElementParams').data.fields;
  if(mode==='condition')t.triggerConditionList[0].fields.conditionParam1=11;
  if(mode==='count-event')c.frequencyType.rawValue=1;
  if(mode==='parent-clear')b.clearType.rawValue=74;
  if(mode==='child-clear')c.clearType.rawValue=74;
  if(mode==='parent-target')b.executeTargetType.rawValue=15;
  if(mode==='child-time')c.time=5000;
  if(mode==='inherit')c.inheritType.rawValue=1;
  if(mode==='snapshot')c.snapshot=true;
  if(mode==='extra-child')b.notDelElementDataList=[b.injectElementDataList[0]];
  expect(compile(input).supported).toBe(false);
});
it('binds the current kungfu formula to the actual external Self earth source and keeps absence unresolved',()=>{
  const nativeOwnerElementDefinitions=commonStacks.objects.filter(o=>o.source.type==='ConfigTStackElementParams'),
    profile=kungfuSource.profiles[0],condition=profile.rules[0].conditions.find(c=>c.conditionParam1===10000),
    input={build:'2160028',formulaPrograms:{1007:condition.nativeFormula},sets:[{setId:null,skillId:1900530,objects:kungfuSource.records}]};
  expect(compile(input)).toMatchObject({supported:false,issues:[{reason:'formula-condition-entity-binding'}]});
  const p=compile({...input,nativeOwnerElementDefinitions});
  expect(p).toMatchObject({supported:true,issues:[],rules:[{eventType:6,conditions:[{conditionParam1:11,conditionParam2:3},
    {conditionParam1:10000,nativeOwnerQueries:{9:{elementId:650,policy:'source-native-self-common-layer-reference'}}}]}]});
  expect(p.rules[0].conditions[1].layerQueries).toEqual({});
  const bad=structuredClone(input);bad.formulaPrograms[1007].formula[0].targetType=2;
  expect(compile({...bad,nativeOwnerElementDefinitions}).supported).toBe(false);
});
it.each(['parent-time','parent-clear','parent-target','child-time','child-tags','extra-child'])('does not admit an altered entry Buff graph: %s',change=>{
  const objects=structuredClone(entryBuffSource.records),buff=objects.find(o=>o.source.type==='ConfigTBuffElementParams').data.fields,
    child=objects.find(o=>o.source.type==='ConfigTChangePropertyElementParams').data.fields;
  if(change==='parent-time')buff.time=0;
  if(change==='parent-clear')buff.clearType.rawValue=0;
  if(change==='parent-target')buff.executeTargetType.rawValue=15;
  if(change==='child-time')child.time=12000;
  if(change==='child-tags')child.defaultPropertyTags=[];
  if(change==='extra-child')buff.notDelElementDataList=[buff.injectElementDataList[0]];
  expect(compile({build:'2160028',sets:[{setId:null,skillId:1900110,objects}]}).supported).toBe(false);
});

it.each(persistentSource.records.filter(r=>r.data.fields.clearType.rawValue===0).map(r=>[r.data.fields.elementConfigId,r]))(
  'compiles current constant elemental property %s through the existing initial effect representation',(_id,object)=>{
    const f=object.data.fields,effects=persistent([object]);
    expect(persistentSource.sourceBuild).toBe('2451868');expect(effects).toHaveLength(1);
    expect(effects[0]).toMatchObject({elementId:f.elementConfigId,targetType:0,durationMs:null,clearType:0,stackMode:'replace',
      maxStacks:1,modifiers:[{attributeId:f.attributeID.rawValue,bucket:'dynamicExtra',valueRaw:f.formulaParams.fields.formulaParamValues[0],propertyTags:[]}]});
  }
);
it('keeps the actual source-exit/death/battle clear flags pending instead of making them permanent',()=>{
  const pending=persistentSource.records.filter(r=>r.data.fields.clearType.rawValue===74);
  expect(pending).toHaveLength(9);for(const object of pending)expect(persistent([object])).toEqual([]);
});
it.each(persistentSource.records.filter(r=>r.data.fields.clearType.rawValue===74).map(r=>[r.data.fields.elementConfigId,r]))(
  'retains source clear flags for %s only under its bound source-lifetime execution reference',(_id,object)=>{
    const result=persistent([object],true);expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({clearType:74,clearOnOwnerDeath:true,sourceClearPolicy:'source-owner-clear-flags-reference',
      modifiers:[{attributeId:object.data.fields.attributeID.rawValue}]});
  }
);
it.each(['inherit','executor'])('keeps unbound %s routing out of the source-clear constant profile',kind=>{
  const object=structuredClone(persistentSource.records.find(r=>r.data.fields.clearType.rawValue===74));
  if(kind==='inherit')object.data.fields.inheritType.rawValue=2;else object.data.fields.executeTargetType.rawValue=15;
  expect(persistent([object],true)).toEqual([]);
});
it.each(['condition','finite','force','probability','unsupported-attribute'])('rejects unsupported constant-property semantics: %s',kind=>{
  const object=structuredClone(persistentSource.records.find(r=>r.data.fields.clearType.rawValue===0)),f=object.data.fields;
  if(kind==='condition')f.defaultConditions=[222];
  if(kind==='finite')f.time=5000;
  if(kind==='force')f.calculateType.rawValue=0;
  if(kind==='probability')f.formulaParams.fields.function_1=5;
  if(kind==='unsupported-attribute')f.attributeID.rawValue=115;
  expect(persistent([object])).toEqual([]);
});
