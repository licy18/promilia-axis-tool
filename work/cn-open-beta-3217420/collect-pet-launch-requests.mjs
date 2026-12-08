import {readFile,writeFile} from 'node:fs/promises';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const directory=dirname(fileURLToPath(import.meta.url));
const stage=resolve(directory,process.argv[2]??'pet-batch-native-forms');
const read=async file=>JSON.parse(await readFile(resolve(stage,file),'utf8'));
const report=await read('pet-catalogue-acceptance.json');
const requests=[],unbound=[];

for(const blocked of report.blocked){
  const source=await read(`pet-source-${blocked.id}.json`);
  const bullets=source.bulletGraph?.bullets??[];
  const sourceBulletIds=new Set(blocked.issues.flatMap(issue=>{
    if(!/spatial|bullet condition|animation curve/.test(issue))return [];
    return [...issue.matchAll(/bullet (\d+)/g)].map(match=>Number(match[1]));
  }));
  if(blocked.issues.some(issue=>issue.includes('pet-bullet-receiving-camp-unbound')||issue.includes('target damage source mode or condition'))){
    const healing=new Set((source.bulletGraph?.elementSources??[]).filter(object=>
      object.source.type==='ConfigTDamageElementParams'&&object.data.fields.damageType?.rawValue===5).map(object=>object.data.fields.elementConfigId));
    const logicById=new Map(source.sourceTables.skillsub_logic.map(row=>[row.skillId,row]));
    const scripts=[...source.controls,...(source.alternateForms??[])];
    for(const bullet of bullets){
      const filter=bullet.data?.fields?.bulletFilterType?.rawValue;
      const unconditionalOtherCamp=[2,3,4,5,6].includes(filter);
      const hasTargetOutput=bullet.branches.some(branch=>branch.actions.some(action=>action.actionType===0&&action.elements?.length));
      const emitsOutsideEnemy=scripts.some(control=>[2,3,4].includes(logicById.get(control.controlId)?.targetType)&&
        control.program.instructions.some(op=>op.fields.bulletShootDataConfigs?.some(shooter=>
          shooter.fields.bullets?.some(shot=>shot.fields.bulletId===bullet.bulletId))));
      if(hasTargetOutput&&(unconditionalOtherCamp||filter===0&&emitsOutsideEnemy||bullet.branches.some(branch=>branch.actions.some(action=>
          action.elements?.some(element=>healing.has(element.elementId))))))sourceBulletIds.add(bullet.bulletId);
    }
  }
  if(blocked.issues.includes('signature 缺少实际结算'))for(const bullet of bullets){
    if(bullet.branches.some(branch=>branch.conditions.some(condition=>
      condition.conditionType?.rawValue===12&&(condition.collisionEntityType&8)!==0)))sourceBulletIds.add(bullet.bulletId);
  }
  if(!sourceBulletIds.size)continue;
  const parents=new Map();
  for(const bullet of bullets)for(const branch of bullet.branches)for(const action of branch.actions){
    for(const shooter of action.summon?.bulletShootDataConfigs??[])for(const born of shooter.fields.bullets??[]){
      const id=born.fields.bulletId;
      if(!parents.has(id))parents.set(id,new Set());
      parents.get(id).add(bullet.bulletId);
    }
  }
  const affectedByEmitter=new Map();
  for(const affected of sourceBulletIds){
    const lineage=new Set([affected]);
    for(const id of lineage){
      if(!affectedByEmitter.has(id))affectedByEmitter.set(id,[]);
      affectedByEmitter.get(id).push(affected);
      for(const parent of parents.get(id)??[])lineage.add(parent);
    }
  }
  const found=new Set(),byPose=new Map();
  for(const control of [...source.controls,...(source.alternateForms??[])]){
    for(const emission of control.program.instructions.filter(row=>row.opcode==='spawn-bullets')){
      // Include the animation prefix so that a constant clip cannot hide
      // an earlier root motion or launch-bone transform.
      const states=[...new Set(control.program.instructions.filter(row=>row.behaviorType==='ConfigAnimationBehaviorData'&&
        row.startFrame<=emission.startFrame).map(row=>row.fields.selectedStateNameVS?.value).filter(Boolean))];
      if(!states.length)continue;
      for(const {fields:shooter}of emission.fields.bulletShootDataConfigs??[]){
        const boneName=shooter.bindBone===true?shooter.boneNameVS?.value:null;
        if(shooter.bindBone===true&&!boneName)continue;
        for(const {fields:shot}of shooter.bullets??[]){
          const affectedBulletIds=affectedByEmitter.get(shot.bulletId);
          if(!affectedBulletIds)continue;
          affectedBulletIds.forEach(id=>found.add(id));
          const key=JSON.stringify([boneName,states]);
          if(!byPose.has(key))byPose.set(key,{petId:blocked.id,boneName,animationStates:states,shooterSources:[]});
          byPose.get(key).shooterSources.push({bulletId:shot.bulletId,controlId:control.controlId,
            formIndex:control.program.formIndex,frame:emission.startFrame,sourceKey:emission.sourceKey,affectedBulletIds});
        }
      }
    }
  }
  requests.push(...byPose.values());
  for(const bulletId of sourceBulletIds)if(!found.has(bulletId))unbound.push({petId:blocked.id,bulletId,
    issue:'缺直接施法发射点或可绑定的动画前缀'});
}
const output=resolve(stage,'unresolved-pet-launch-requests.json');
await writeFile(output,JSON.stringify({dataBuild:report.build,requests,unbound},null,2)+'\n');
console.log(JSON.stringify({requests:requests.length,pets:new Set(requests.map(row=>row.petId)).size,unbound:unbound.length,output}));
