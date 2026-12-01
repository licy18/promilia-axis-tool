import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {isDeepStrictEqual} from 'node:util';
const root=resolve(fileURLToPath(new URL('../..',import.meta.url)));
const read=async p=>JSON.parse(await readFile(resolve(root,p),'utf8'));
const [bundle,catalog,levels]=await Promise.all([
  read('work/cb3-cn-0306/xiaoyu-101010/intake.json'),
  read('work/cb3-cn-0306/xiaoyu-101010/action-programs.json'),
  read('work/cb3-cn-2302423/tables/Assets/ResourcesAssets/Config/NewTable/skill_level.json')]);
const skills=[];
for(let skillId=10101001;skillId<=10101005;skillId++) {
  const skill=bundle.skills.find(s=>s.skillId===skillId),control=bundle.controls.find(c=>c.skillId===skillId);
  for(const level of skill.levels)if(!isDeepStrictEqual(level.sourceRow,levels.rows.find(r=>r.id===level.sourceRow.id)))
    throw new Error(`Current skill source differs: ${skillId}/${level.sourceRow.level}`);
  skills.push({skillId,levelResolution:skill.levelResolution,forms:catalog.programs.filter(p=>p.controlId===skillId).map(p=>({
    formIndex:p.formIndex,sourceFrameCounts:control.players[p.formIndex].frameCountDict,
    bridges:p.instructions.filter(i=>i.behaviorType==='ConfigEventBridgeBehaviorData').map(i=>({
      ordinal:i.ordinal,startFrame:i.startFrame,endFrame:i.endFrame,bridgeType:i.fields.bridge.rawValue,
      nextSkillId:i.fields.skillId,nextFormIndex:i.fields.skillIndex,sourceKey:i.sourceKey})),
    independentRequests:p.instructions.filter(i=>i.behaviorType==='ConfigIndependentSkillBehaviorData').map(i=>({
      ordinal:i.ordinal,startFrame:i.startFrame,group:i.fields.setIndependentSkillGroup,sourceKey:i.sourceKey})),
    independentMembers:p.instructions.filter(i=>i.fields?.independentUse===true).map(i=>({
      ordinal:i.ordinal,startFrame:i.startFrame,endFrame:i.endFrame,group:i.fields.independentSkillGroup,
      opcode:i.opcode,ownElements:i.ownElements??[],targetElements:i.targetElements??[],sourceKey:i.sourceKey})),
    rootInjections:p.instructions.filter(i=>i.fields?.independentUse!==true&&['inject-own','inject-window','spawn-bullets'].includes(i.opcode)).map(i=>({
      ordinal:i.ordinal,startFrame:i.startFrame,opcode:i.opcode,ownElements:i.ownElements??[],targetElements:i.targetElements??[],sourceKey:i.sourceKey}))
  }))});
}
const report={dataBuild:'2302423',mechanicsBuild:'2160028',scope:'source inventory, not action-runtime acceptance',
  evidence:['work/cb3-cn-2302423/table-row-diff.json','work/cb3-cn-2302423/decoded/report.json'],skills};
await writeFile(resolve(root,'work/visual-continuation/normal-chain-source-audit-20261016.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(skills.map(s=>({skillId:s.skillId,forms:s.forms.map(f=>({form:f.formIndex,
  bridges:f.bridges.filter(b=>b.bridgeType===0).map(b=>[b.startFrame,b.endFrame,b.nextSkillId,b.nextFormIndex]),
  independentRequests:f.independentRequests.map(r=>r.startFrame),independentMemberCount:f.independentMembers.length}))})),null,2));
