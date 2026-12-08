import {it,expect} from 'vitest';
import han from '../../data/generated/cn-character-sources/cnCharacterSource_101003.json';
import xiaoyu from '../../data/generated/cn-character-sources/cnCharacterSource_101010.json';
import {compileCnProject} from '../../simulation/compiler/compileCnProject';
import {createCnCharacterPlanningInput} from '../../domain/cnCharacterPlanning';
import {createCurrentCnPlanning,resolveCnPlanningSource,createCnPlanningActionDraft} from '../../domain/cnPlanningDraft';
import {CN_PLANNING_REFERENCE_BASELINE} from '../../domain/cnPlanningCalculation';
import {compileCnTeamSwitches,createCnTeamSwitchBinding,assertCnTeamForegroundInputs} from '../../simulation/compiler/compileCnTeamSwitches';

function input(times=[1000,2000,3000,26000,27000]){
  const planning=createCurrentCnPlanning(),catalog=resolveCnPlanningSource(planning).catalog;
  const pieces=[han,xiaoyu].map(source=>{
    const characterId=source.bundle.hero.id;
    return createCnCharacterPlanningInput({planning,teamSlots:[{characterId}],
      baseline:{...CN_PLANNING_REFERENCE_BASELINE,nativePanel:0,firstPassiveStartup:0},
      actions:[createCnPlanningActionDraft({catalog,id:`A-${characterId}`,characterId,skillId:characterId*100+1,startMs:0})]},source);
  });
  const gameData={...pieces[0].gameData,heroBundles:pieces.flatMap(piece=>piece.gameData.heroBundles),
    sourceSnapshot:{...pieces[0].gameData.sourceSnapshot,characterIds:pieces.map(piece=>piece.gameData.heroBundles[0].hero.id)}};
  const project={...pieces[0].project,actors:pieces.flatMap(piece=>piece.project.actors)};
  const scenario=compileCnProject(project,gameData);
  const roster=scenario.actors.map((actor,slot)=>({slot,entityId:`hero-${actor.characterId}`,actorId:actor.id,characterId:actor.characterId}));
  const actions=times.map((startMs,index)=>({id:`switch-${index}`,type:'switch',startMs,
    targetActorId:roster[index%2===0?1:0].actorId}));
  const teamSwitches=createCnTeamSwitchBinding({sourceSnapshotId:han.sourceSnapshotId,roster,initialActorId:roster[0].actorId,actions});
  const rows=new Map(pieces.flatMap(piece=>piece.cnCombatContract.automaticActionBridges.cooldownSources.logicRows).map(row=>[row.skillId,row]));
  const contract={teamSwitches,sourceSkillCooldown:pieces[0].cnCombatContract.sourceSkillCooldown,
    automaticActionBridges:{cooldownSources:{logicRows:[...rows.values()]}}};
  return {scenario,contract,gameData};
}

it('derives only the actually owned leave and entry skills, skipping their 24-second cooldown without rejecting the switch',()=>{
  const result=compileCnTeamSwitches(input());
  expect(result.state.requests.every(request=>request.accepted)).toBe(true);
  expect(result.generated.map(action=>[action.sourceSwitchActionId,action.skillId]))
    .toEqual([['switch-0',10100322],['switch-0',10101021],['switch-4',10100322],['switch-4',10101021]]);
  expect(result.releases.filter(release=>release.switchActionId==='switch-2').map(release=>[release.triggered,release.reason]))
    .toEqual([[false,'star-carry-cooldown'],[false,'star-carry-cooldown']]);
  expect(result.releases.filter(release=>release.switchActionId==='switch-1').every(release=>release.reason==='no-owned-star-carry-slot')).toBe(true);
  expect(result.controlTimeline.intervals.map(window=>[window.actorId,window.startMs,window.endMs])).toEqual([
    ['actor-101003',0,1000],['actor-101010',1000,2000],['actor-101003',2000,3000],
    ['actor-101010',3000,26000],['actor-101003',26000,27000],['actor-101010',27000,39000]]);
});

it('requires ordinary skills in their half-open foreground windows while accepting actual generated outgoing skills',()=>{
  const options=input(),switches=compileCnTeamSwitches(options);
  const action={id:'ordinary',type:'skill',actorId:'actor-101003',skillId:10100301,startMs:1000};
  expect(()=>assertCnTeamForegroundInputs({...options,switches,actions:[action]})).toThrow('前台窗口');
  expect(()=>assertCnTeamForegroundInputs({...options,switches,actions:[{...action,actorId:'actor-101010',skillId:10101001}]})).not.toThrow();
  expect(()=>assertCnTeamForegroundInputs({...options,switches,actions:switches.generated})).not.toThrow();
  expect(()=>assertCnTeamForegroundInputs({...options,switches,actions:[{...action,sourceSwitchActionId:'switch-0',sourceTriggeredFragment:true}]})).toThrow('前台窗口');
});

it('keeps the source short switch lock distinct from star-carry cooldown and does not create skills for a rejected transition',()=>{
  const options=input([1000,1020,2000]);
  options.contract.teamSwitches.inputs[2].targetSlot=0;
  const result=compileCnTeamSwitches(options);
  expect(result.state.requests[1]).toMatchObject({accepted:false,reason:'native-switch-state-cooldown'});
  expect(result.generated.some(action=>action.sourceSwitchActionId==='switch-1')).toBe(false);
});
