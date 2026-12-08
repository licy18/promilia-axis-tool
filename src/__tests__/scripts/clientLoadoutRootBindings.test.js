import {it,expect} from 'vitest';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,writeFileSync,rmSync,realpathSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve,sep} from 'node:path';
import source from '../../../fixtures/client-intake/cn-visitor-soul-2451868.json';

function compile(input){
 const root=realpathSync(tmpdir()),directory=mkdtempSync(join(root,'azpr-visitor-root-'));
 try{
  const native=join(directory,'source.json'),output=join(directory,'profiles.json');
  writeFileSync(native,JSON.stringify(input));
  execFileSync('python',['work/cb3-cn-2302423/build-loadout-effect-profiles.py','--source',native,'--entries','1900980',
   '--before-damage-reference','--out',output],{cwd:process.cwd(),encoding:'utf8',stdio:['pipe','pipe','pipe']});
  return JSON.parse(readFileSync(output,'utf8')).gradeSkills;
 }finally{
  const target=resolve(directory);if(!target.startsWith(root+sep))throw new Error('Temporary root escaped');
  rmSync(target,{recursive:true,force:true});
 }
}
const objects=()=>structuredClone(source),card=s=>s.records.find(r=>r.source.localId==='727357654425550295').data.fields,
 self=s=>s.records.find(r=>r.source.localId==='965472633296402235').data.fields;

it('keeps the real empty card branch without registering the same trigger twice on Self',()=>{
 expect(source.sourceBuild).toBe('2451868');const profiles=compile(source);expect(profiles).toHaveLength(5);
 for(const [index,p] of profiles.entries()){
  expect(p.supported).toBe(true);expect(p.issues).toEqual([]);expect(p.initialElementSources).toHaveLength(1);
  expect(p.rootInjectionBranches).toHaveLength(2);
  expect(p.rootInjectionBranches.find(b=>b.directInjectTargetType===18)).toMatchObject({
   policy:'source-empty-kibo-card-mask-reference',injectCardIndex:0,injectCardType:0,selectedTargetCount:0,
   source:{localId:'727357654425550295'}});
  expect(p.nativeBeforeDamageProperty).toMatchObject({policy:'source-before-damage-party-property-reference',
   elementSources:[{assetPath:'Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_19009802.asset'}]});
  expect(p.rules).toMatchObject([{eventType:1,cooldownMs:100,conditions:[{conditionParam1:8,conditionParam2:35}],
   effects:[{targetType:15,durationMs:6000,modifiers:[{attributeId:229,valueRaw:[120,150,180,210,240][index]}]}]}]);
 }
 expect(source.records.find(r=>r.source.type==='ConfigTChangePropertyElementParams').data.fields.formulaParams.fields.formulaParamValues[0]).toBe(97000);
});
it.each(['nonzero-mask','missing-mask','unknown-camp','unknown-target'])('keeps unbound card selection pending: %s',mode=>{
 const s=objects(),f=card(s);
 if(mode==='nonzero-mask')f.injectCardIndex.rawValue=1;
 if(mode==='missing-mask')delete f.injectCardIndex;
 if(mode==='unknown-camp')f.injectCardType.rawValue=2;
 if(mode==='unknown-target')f.directInjectTargetType.rawValue=17;
 for(const p of compile(s)){expect(p.supported).toBe(false);expect(p.nativeBeforeDamageProperty).toBeUndefined();
  expect(p.issues).toContainEqual({reason:'root-injection-target-or-lifecycle'});}
});
it('does not use the empty card branch to replace a missing active Self root',()=>{
 const s=objects();self(s).directInjectTargetType.rawValue=18;
 for(const p of compile(s)){expect(p.supported).toBe(false);expect(p.initialElementSources).toEqual([]);
  expect(p.issues).toContainEqual({reason:'missing-root-injection'});}
});
it.each(['element','receiver','duration'])('requires the actual finite before-damage party graph: %s',mode=>{
 const s=objects(),t=s.records.find(r=>r.source.type==='ConfigTTriggerElementParams').data.fields,
  property=s.records.find(r=>r.source.type==='ConfigTChangePropertyElementParams').data.fields;
 if(mode==='element')t.triggerConditionList[0].fields.conditionParam2=36;
 if(mode==='receiver')t.triggerEffectList[0].fields.targetType.rawValue=0;
 if(mode==='duration')property.time=5000;
 expect(()=>compile(s)).toThrow();
});
