import {createImmutableRuntimeSource} from './immutableRuntimeData';

// Shared by the Worker and direct core entry. Only source definitions are
// frozen; project, inventory, actor state and runtime policy stay detached.
export function prepareCnRuntimeDefinitions(value){
  return createImmutableRuntimeSource(value,input=>{
    const c=input.cnCombatContract;
    return [
      c.actionLayerBindings?.objects,c.actionLayerBindings?.formulas,c.actionLayerBindings?.catalog?.programs,
      c.counterTriggers?.objects,c.counterTriggers?.formulas,c.counterTriggers?.catalog?.programs,
      c.targetInjections?.objects,c.targetInjections?.formulas,c.automaticActionPrograms?.freezeFeedback,
      c.nativeSkillBindings?.catalog?.skills,c.nativeSkillBindings?.catalog?.controls,
      ...(input.gameData?.heroBundles??[]).flatMap(bundle=>[bundle.skills,bundle.controls]),
      ...(c.automaticActionPrograms?.templates??[]).flatMap(template=>[template.program,template.recoveryIdsBySource]),
      ...(c.automaticBulletBirths?.templates??[]).map(template=>template.recoveryIdsBySource),
    ];
  });
}
