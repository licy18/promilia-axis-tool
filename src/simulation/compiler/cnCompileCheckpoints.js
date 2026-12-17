import {isImmutableRuntimeDefinition} from '../../domain/immutableRuntimeData';
import {isCnHandoffProbeInput} from '../mechanics/cnHandoffProbe';

const definitionsByCache=new WeakMap();
const unsupported=Symbol('unsupported-checkpoint-value');
const limit=48;

// Keys use exact data with per-cache identities for deeply immutable
// definitions. Dynamic values are encoded anew, including absent fields.
export function createCnCompileCheckpointAccess(cache,context){
  if(!cache||context===null)return null;
  let definitions=definitionsByCache.get(cache);
  if(!definitions){
    definitions={ids:new WeakMap(),contents:new Map(),chars:0,nextId:0};
    definitionsByCache.set(cache,definitions);
  }
  const encode=value=>{
    const ancestors=new WeakSet();
    const visited=new WeakMap();
    const visitedDefinitions=new WeakMap();
    const visit=(node,insideDefinition=false)=>{
      if(node===null)return 'null';
      if(node===undefined)return 'u';
      if(typeof node==='string')return JSON.stringify(node);
      if(typeof node==='boolean')return String(node);
      if(typeof node==='number'&&Number.isFinite(node))return Object.is(node,-0)?'-0':String(node);
      if(typeof node==='bigint')return `i${node}`;
      if(typeof node!=='object')throw unsupported;
      if(!insideDefinition&&isImmutableRuntimeDefinition(node)){
        let id=definitions.ids.get(node);
        if(id===undefined){
          // Some definitions acquire a fresh immutable wrapper per bind.
          // Intern the exact content once; hashes alone cannot prove equality.
          const content=visit(node,true);
          id=definitions.contents.get(content);
          if(id===undefined){
            id=definitions.nextId++;
            if(content.length<=16_000_000){
              while(definitions.chars+content.length>16_000_000||definitions.contents.size>=512){
                const oldest=definitions.contents.keys().next().value;
                definitions.contents.delete(oldest);
                definitions.chars-=oldest.length;
              }
              definitions.contents.set(content,id);
              definitions.chars+=content.length;
            }
          }
          definitions.ids.set(node,id);
        }
        return `d${id}`;
      }
      const proto=Object.getPrototypeOf(node);
      if(ancestors.has(node)||Object.getOwnPropertySymbols(node).length||
          proto!==Object.prototype&&proto!==null&&proto!==Array.prototype)throw unsupported;
      const memo=insideDefinition?visitedDefinitions:visited;
      if(memo.has(node))return memo.get(node);
      ancestors.add(node);
      const entries=Object.keys(node).map(key=>{
        const descriptor=Object.getOwnPropertyDescriptor(node,key);
        if(!Object.hasOwn(descriptor,'value'))throw unsupported;
        return `${JSON.stringify(key)}:${visit(descriptor.value,insideDefinition)}`;
      });
      const encoded=`${Array.isArray(node)?`a${node.length}`:''}{${entries.join(',')}}`;
      ancestors.delete(node);
      memo.set(node,encoded);
      return encoded;
    };
    try{return visit(value);}catch(error){if(error!==unsupported)throw error;return null;}
  };
  const base=encode(context);
  if(base===null)return null;
  return {
    key(inputs){
      const suffix=encode(inputs);
      return suffix===null?null:`${base}|${suffix}`;
    },
    get(key){
      if(key===null||!cache.has(key))return null;
      const checkpoint=cache.get(key);
      cache.delete(key);
      cache.set(key,checkpoint);
      return checkpoint;
    },
    set(key,checkpoint){
      if(key===null||cache.has(key))return;
      cache.set(key,checkpoint);
      if(cache.size>limit)cache.delete(cache.keys().next().value);
    },
  };
}

export function cnCompileCheckpointContext({project,contract,gameData,inputs,scope,flags}){
  const hasProbe=rows=>rows?.some(row=>isCnHandoffProbeInput(row.actionId??row.id));
  if(hasProbe(inputs)||hasProbe(project.actions)||hasProbe(contract.teamInputs)||
      hasProbe(contract.teamSwitches?.inputs)||hasProbe(contract.sourceInputSequence?.inputs)||
      hasProbe(contract.nativePetCommands?.commands))return null;
  const {actions:_actions,metadata,...staticProject}=project;
  const {planningAdapter,...settings}=metadata??{};
  const {actions:_presentationActions,...presentation}=planningAdapter??{};
  const {sourceInputSequence,teamInputs:_teamInputs,teamSwitches,teamSwitchState:_switchState,
    normalInputGestures,automaticChargingInputs,...definitions}=contract;
  const {inputs:_sourceInputs,...sourceSequence}=sourceInputSequence??{};
  const {inputs:_switchInputs,...switchState}=teamSwitches??{};
  const {inputs:_tapInputs,...gestures}=normalInputGestures??{};
  const {inputs:_chargeInputs,...charging}=automaticChargingInputs??{};
  return [scope,flags,gameData,{...staticProject,metadata:{...settings,planningAdapter:presentation}},
    definitions,sourceSequence,switchState,gestures,charging];
}

export function cnCompileInputPrefix(contract,inputs){
  const taps=new Map(contract.normalInputGestures?.inputs?.map(row=>[row.actionId,row]));
  const charges=new Map(contract.automaticChargingInputs?.inputs?.map(row=>[row.actionId,row]));
  return inputs.map(row=>[row,taps.get(row.actionId),charges.get(row.actionId)]);
}

export const cnExpandedScenarioFields=['cnBridgeDerivations','cnCounterDerivations','cnInstantCounterSources',
  'cnPostCounterInputDerivations','cnPostCounterBridgeInputs','cnTriggeredSkillDerivations','cnTimelineDisplayFacts'];

// A checkpoint stores compiled instructions and source observations, not a
// world, resource ledger, callbacks, or output report. Rebind to the current
// request's compiled actors/target on restore.
export function captureCnCompileCheckpoint(scenario,observedProgramPrefix){
  const {contract:_contract,...observations}=observedProgramPrefix??{};
  return structuredClone({
    actions:scenario.actions.map(({actor:_actor,target:_target,...action})=>action),
    derived:Object.fromEntries(cnExpandedScenarioFields.filter(key=>scenario[key]!=null).map(key=>[key,scenario[key]])),
    observedProgramPrefix:observedProgramPrefix?observations:null,
  });
}

export function restoreCnCompileCheckpoint(scenario,checkpoint){
  const {actions,derived}=structuredClone(checkpoint);
  const actors=new Map(scenario.actors.map(actor=>[actor.id,actor]));
  const restored={...scenario};
  for(const field of cnExpandedScenarioFields)delete restored[field];
  return {...restored,...derived,actions:actions.map(action=>({
    ...action,actor:actors.get(action.actorId),target:scenario.enemy,
  }))};
}
