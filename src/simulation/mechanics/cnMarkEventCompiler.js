import { CN_MARK_ELEMENT_NAMES,resolveCnCommonMarkConsumption,resolveCnCommonMarkGainCount,resolveCnCommonStackSource } from '../../domain/cnCommonMarks';
import { compareSourceSequencePaths } from '../../domain/actionSourceSequence';
import {qFromFloat,qFromInt,qToNumber} from './verifiedCombatFormulaRuntime';
import {evaluateCnNativeFormula} from './cnNativeFormula';
import {createCnWindConsumeObserver} from './cnWindConsumeObserver';
import {resolveCnPlayerControlAt} from './cnPlayerSwitchState';
import {resolveCnElementReferenceLifetime,cnElementUpdateDelta} from './cnElementReferenceLifetime';
import {supportsCnOwnSpSource} from './cnSpRecovery';
import {isCnRuntimeBuild} from '../compiler/cnSourceSnapshot';
import {bindCnPetDamagePanel,pickCnPetOutputIdentity,resolveCnPetOutput} from './cnPetCommandRuntime';
export { createCnControlDecay } from './cnControlDecay';

const properties={PENETRATION:29,MASTERY:229,WDM_PHYSICAL:202,DEF:3};
const clockMetadata=clock=>Object.fromEntries(Object.entries(clock).filter(([key])=>!['localTimeScaleAt','localTimeAt','worldTimeScale'].includes(key)));

// Current StackElement increments MyFloat once per native update, resets on
// every admitted merge (including a capped merge), and never catches up more
// than one layer in an update. Integer batching skips only unchanged ticks.
function createCnSharedStackDecayReference({scenario,clock,element}){
  if(clock?.policy!=='source-unscaled-grid-reference'||clock.sourceSnapshotId!==scenario.sourceSnapshot?.id||
      !Number.isSafeInteger(clock.stepMs)||clock.stepMs<1||clock.stepMs>1000)
    throw new Error('共同印记衰减需要当前来源的原生参考时钟');
  const step=clock.stepMs,delta=qFromFloat(Math.fround(step/1000)),limit=qFromInt(40);
  const ordinal=['none','fire','wind','earth','wood','ice','water','thunder','light','dark'].indexOf(element);
  if(delta<=0n||ordinal<1)throw new Error('共同印记衰减时钟或元素不受支持');
  let elapsed=0n,lastTick=0;
  const path=timeMs=>[Math.floor(timeMs/step),4,Number.MAX_SAFE_INTEGER,ordinal];
  return {get elapsed(){return elapsed;},reset(){elapsed=0n;},
    advance(timeMs,sourceSequencePath,count){
      let end=Math.floor(timeMs/step)*step;
      if(end===timeMs&&sourceSequencePath&&compareSourceSequencePaths(path(end),sourceSequencePath)>=0)end-=step;
      const decays=[];
      if(end<=lastTick)return {count,decays};
      if(count<=0){lastTick=end;return {count,decays};}
      const lose=t=>{count--;elapsed=0n;decays.push({id:`native-stack-decay:${element}:${t}`,kind:'decay-update',element,
        timeMs:t,sourceSequencePath:path(t),count,elapsedSeconds:0,clockPolicy:clock.policy});};
      if(clock.localTimeScaleAt){
        for(let t=lastTick+step;t<=end&&count>0;t+=step){
          elapsed+=qFromFloat(cnElementUpdateDelta(clock,t,step/1000));
          if(elapsed>=limit)lose(t);
        }
        lastTick=end;return {count,decays};
      }
      const first=lastTick+step;
      elapsed+=delta;lastTick=first;
      if(elapsed>=limit)lose(first);
      while(count>0&&lastTick<end){
        const remaining=BigInt((end-lastTick)/step),needed=(limit-elapsed+delta-1n)/delta;
        if(remaining<needed){elapsed+=remaining*delta;lastTick=end;break;}
        lastTick+=Number(needed)*step;lose(lastTick);
      }
      lastTick=end;return {count,decays};
    }};
}
const leaves={fire:[196,1,5000],thunder:[296,7,-1],ice:[395,5,-1],dark:[498,9,5000],
  wood:[596,4,-1],earth:[697,3,-1],wind:[796,2,-1],water:[897,6,5000],light:[997,8,-1]};
const consumedBuffs={thunder:{id:293,mode:'cover',capacity:1},wood:{id:595,mode:'cover',capacity:1},
  earth:{id:695,mode:'coexist',capacity:5},water:{id:898,mode:'coexist',capacity:5},
  dark:{id:421,mode:'coexist',capacity:5}};

const commonConsumeSources={199:{element:'fire',children:[196,198]},299:{element:'thunder',children:[296,294]},
  399:{element:'ice',children:[394,395]},499:{element:'dark',children:[498,421,422,423,424,425,426,427,428,429,430]},
  599:{element:'wood',children:[596,594]},699:{element:'earth',children:[697,695]},799:{element:'wind',children:[796,794]},
  899:{element:'water',children:[897,898]},999:{element:'light',children:[997,996]}};
export function resolveCnCommonConsumeSource(element,nodes){
  const f=element?.data?.fields,s=element?.source,profile=commonConsumeSources[f?.elementConfigId];
  if(!profile||s.type!=='ConfigTBuffElementParams'||s.localId!=='0'||
      s.assetPath!==`Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_${f.elementConfigId}.asset`||
      f.combineType?.rawValue!==1||f.snapshot!==false||f.time!==(profile.element==='ice'?0:100)||
      f.formulaParams?.fields?.function_1!==1||f.formulaParams.fields.formulaParamValues[6]!==10000||
      f.injectElementDataList?.length||f.notDelElementDataList?.length!==profile.children.length)return null;
  const children=[];
  for(const [index,id]of profile.children.entries()){
    const ref=f.notDelElementDataList[index],key=`Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_${id}.asset|0`;
    if(ref.null||`${ref.assetPath}|${ref.localId}`!==key||!nodes.has(key))return null;
    children.push(nodes.get(key));
  }
  return {...profile,rootElementId:f.elementConfigId,children};
}
export function compileCnSourceFireUpdates({scenario,timeMs,clock,trigger}){
  const f=trigger?.data?.fields;
  if(trigger?.source.type!=='ConfigTTriggerElementParams'||f.elementConfigId!==198||f.triggerType?.rawValue!==0||
      f.triggerParam1!==1||f.triggerParam2!==1000||f.timeExeFirstFrame!==false||f.duration!==6100||
      f.triggerFrequency!==0||clock?.policy!=='source-unscaled-grid-reference'||clock.sourceSnapshotId!==scenario.sourceSnapshot?.id||
      !Number.isSafeInteger(clock.stepMs)||clock.stepMs<1||clock.stepMs>1000||!Number.isSafeInteger(timeMs)||timeMs<0)
    throw new Error('火印记周期需要当前198源与明确世界更新时钟');
  const updates=[];let elapsed=0,previous=timeMs;
  const lifetime=resolveCnElementReferenceLifetime({scenario,timeMs,totalMs:f.duration,clock});
  for(let next=(Math.floor(timeMs/clock.stepMs)+1)*clock.stepMs;next<=scenario.time.durationMs;next+=clock.stepMs){
    elapsed=Math.fround(elapsed+cnElementUpdateDelta(clock,next,(next-previous)/1000));previous=next;
    if(lifetime.reference.expiresAtMs!=null&&next>=lifetime.reference.expiresAtMs)break;
    updates.push({timeMs:next,elapsedRawQ16:qFromFloat(elapsed).toString(),active:true,canTrigger:true});
  }
  return updates;
}

// OnUpdate only rearms; AfterDamage emits additional hits. One source damage
// ID may visit each target once until the next rearm.
export function createCnLightAdditionalHitRuntime({source,initialIntervalSeconds,initialReady}) {
  const f=source?.data?.fields;
  if(source?.source.assetPath!=='Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_950.asset'||source.source.localId!=='0'||
      f?.elementConfigId!==950||f.hasAdditionalHit!==true||f.additionalHitRefreshTime!==5||
      !Number.isFinite(initialIntervalSeconds)||initialIntervalSeconds<0||initialIntervalSeconds>=5||typeof initialReady!=='boolean')
    throw new Error('CN light additional hits require current source and explicit initial timer state');
  let elapsed=Math.fround(initialIntervalSeconds),ready=initialReady,lastId=null,last=null;
  const targets=new Set(),ticks=[],journal=[];
  return {ticks,journal,advance(step){
    if(!Number.isInteger(step.timeMs)||step.timeMs<0||!Array.isArray(step.sourceSequencePath)||!step.sourceSequencePath.length||
        !step.sourceSequencePath.every(n=>Number.isSafeInteger(n)&&n>=0)||
        last&&(step.timeMs<last.timeMs||step.timeMs===last.timeMs&&compareSourceSequencePaths(step.sourceSequencePath,last.sourceSequencePath)<=0))
      throw new Error('CN light callback steps require native time/source order');
    last=step;
    if(step.kind==='update') {
      if(!Number.isFinite(step.deltaSeconds)||step.deltaSeconds<0) throw new Error('CN light callback delta invalid');
      elapsed=Math.fround(elapsed+Math.fround(step.deltaSeconds));
      if(elapsed>=5) {ready=true;elapsed=0;}
      const result={...step,ready,elapsed};journal.push(result);return result;
    }
    if(step.kind!=='after-damage'||!step.damageEventId||!step.targetId) throw new Error('CN light callback needs actual damage event and target identity');
    if(ready) {ready=false;targets.clear();lastId=step.damageEventId;}
    const triggered=lastId===step.damageEventId&&!targets.has(step.targetId);
    if(triggered) {targets.add(step.targetId);ticks.push({...step});}
    const result={...step,triggered,ready,elapsed};journal.push(result);return result;
  }};
}
export function compileCnLightAdditionalHits({steps,...binding}){
  if(!Array.isArray(steps))throw new Error('CN light callbacks require ordered steps');
  const runtime=createCnLightAdditionalHitRuntime(binding);
  for(const step of steps)runtime.advance(step);
  return {ticks:runtime.ticks,journal:runtime.journal};
}

// Explicitly admitted acquisitions and native update deltas. Acquisition
export function compileCnLightInstanceWindows({scenario,transitions=[],binding}) {
  if(!binding) return {windows:[],reactions:[]};
  const automaticClock=binding.clock!=null;
  if(automaticClock&&(binding.clock.policy!=='stationary-unscaled-reference'||!Number.isSafeInteger(binding.clock.stepMs)||
      binding.clock.stepMs<1||binding.clock.stepMs>1000||binding.updates!=null))
    throw new Error('CN light reference clock requires stepMs 1..1000 without manual updates');
  const explicitUpdates=automaticClock?[]:binding.updates;
  if(binding.policy!=='positive-normal-hp-damage-reference'||!scenario.actors.some(a=>a.id===binding.actorId)||binding.damage?.mode!=='overlimit'||
      !Array.isArray(explicitUpdates)||explicitUpdates.some(u=>u.kind!=='update'||u.timeMs>scenario.time.durationMs))
    throw new Error('CN automatic light instances require actor, reference policy and update stream');
  compileCnLightAdditionalHits({...binding,steps:explicitUpdates});
  const states=transitions.filter(t=>t.element==='light'),seen=new Set(),positions=new Set();
  for(const t of states) {
    if(!t.id||seen.has(t.id)||!Number.isInteger(t.count)||t.count<0||t.count>5||!Number.isInteger(t.timeMs)||t.timeMs<0||t.timeMs>scenario.time.durationMs||
        !Array.isArray(t.sourceSequencePath)||!t.sourceSequencePath.length||!t.sourceSequencePath.every(n=>Number.isSafeInteger(n)&&n>=0)||
        !scenario.actions.some(a=>a.id===t.sourceActionId)||!t.sourceIdentity?.asset||typeof t.sourceIdentity.localId!=='string')
      throw new Error('CN light instance transition source invalid');
    const pos=`${t.timeMs}|${t.sourceSequencePath.join('.')}`;
    if(positions.has(pos)) throw new Error('CN light instance transitions need distinct source positions');
    seen.add(t.id);positions.add(pos);
  }
  states.sort((a,b)=>a.timeMs-b.timeMs||compareSourceSequencePaths(a.sourceSequencePath,b.sourceSequencePath));
  const windows=[];
  let active=null;
  for(const t of states) {
    if(t.count>0&&!active) {
      active={id:`light-instance:${t.id}`,transitionId:t.id,element:'light',count:t.count,timeMs:t.timeMs,endTimeMs:scenario.time.durationMs,
        sourceSequencePath:[...t.sourceSequencePath],sourceIdentity:t.sourceIdentity,actorId:binding.actorId,actionId:t.sourceActionId,
        countsFromState:true,ticks:[],damage:structuredClone(binding.damage)};
      windows.push(active);
    } else if(t.count===0&&active) {
      active.endTimeMs=t.timeMs;active.endSourceSequencePath=[...t.sourceSequencePath];active=null;
    }
  }
  const reactions=windows.map((w,instanceIndex)=>{
    let updates=explicitUpdates;
    if(automaticClock) {
      updates=[];let previous=w.timeMs;
      for(let t=(Math.floor(w.timeMs/binding.clock.stepMs)+1)*binding.clock.stepMs;t<=w.endTimeMs;t+=binding.clock.stepMs) {
        updates.push({kind:'update',timeMs:t,sourceSequencePath:[scenario.actions.length,instanceIndex,updates.length],deltaSeconds:cnElementUpdateDelta(binding.clock,t,(t-previous)/1000)});
        previous=t;
      }
      w.clock={...clockMetadata(binding.clock),ordering:'after-action-events',initialIntervalSeconds:binding.initialIntervalSeconds,initialReady:binding.initialReady};
    }
    return {policy:binding.policy,windowId:w.id,source:binding.source,initialIntervalSeconds:binding.initialIntervalSeconds,
      initialReady:binding.initialReady,updates:updates.filter(u=>(u.timeMs>w.timeMs||u.timeMs===w.timeMs&&compareSourceSequencePaths(u.sourceSequencePath,w.sourceSequencePath)>0)&&
        (u.timeMs<w.endTimeMs||u.timeMs===w.endTimeMs&&(!w.endSourceSequencePath||compareSourceSequencePaths(u.sourceSequencePath,w.endSourceSequencePath)<0)))};
  });
  return {windows,reactions};
}

// Explicitly admitted acquisitions and native update deltas. Acquisition
// admission and consuming marks remain separate, unbound mechanisms.
// ConsumePackElement.CalculateConsumeCount / DoConsume / DoInject. Selection
// and actual removal are distinct: KeyFrame supplies the runtime flag.
function supportsCnCommonMarkCheckShape(element,formulas,targets,elements){
  const f=element?.data?.fields;
  return element?.source?.type==='ConfigTConsumePackElementParams'&&f.consumeMode===0&&f.consume===false&&
    [0,1,2].includes(f.checkTarget)&&targets.includes(f.executeTarget)&&f.skillId_1===0&&f.skillId_2===0&&
    Number.isSafeInteger(f.consumeLayerNum)&&f.consumeLayerNum>0&&Number.isSafeInteger(f.consumeLayerMaxNum)&&
    Array.isArray(f.elementArr)&&f.elementArr.length>0&&f.elementArr.every(id=>elements.includes(id))&&
    ['injectElementDataList_1','injectElementDataList_2','injectElementDataEffects'].every(key=>Array.isArray(f[key]))&&
    formulas?.find(formula=>formula.id===f.formulaParams?.fields?.function_1)?.formula.every(item=>item.elementType!==1||[1,2,3].includes(item.targetType)||
      item.targetType===4&&item.typeInt===-1&&Number.isSafeInteger(item.customInt)&&item.customInt<0)===true;
}
export function supportsCnOwnCommonMarkCheck(element,formulas){
  return supportsCnCommonMarkCheckShape(element,formulas,[1,2],[150,250,350,450,550,650,750,850,950]);
}
export function supportsCnTargetCommonMarkCheck(element,formulas,nodes){
  if(!supportsCnCommonMarkCheckShape(element,formulas,[0],[150,250,350,450,550,650,750,850,950]))return false;
  const f=element.data.fields,refs=[...f.injectElementDataList_1,...f.injectElementDataList_2,
    ...f.injectElementDataEffects.flatMap(row=>row.fields.elements)];
  return refs.every(ref=>{
    if(ref?.null)return true;
    const child=nodes.get(`${ref?.assetPath}|${ref?.localId}`),cf=child?.data.fields;
    return child?.source.type==='ConfigTDamageElementParams'&&[1,2,3,4].includes(cf.damageType?.rawValue)&&
      cf.snapshot===false&&cf.minimunHpValue===0&&cf.executeTargetType?.rawValue===0;
  });
}
export function supportsCnSourceCommonConsumption(element,formulas,nodes,suppressedPassiveSkillIds=[],allowCheck=false){
  const f=element?.data?.fields;
  if(element?.source?.type!=='ConfigTConsumePackElementParams'||f.consumeMode!==0||f.consume!==true&&!(allowCheck&&f.consume===false)||f.executeTarget!==0||
      ![0,1,2].includes(f.checkTarget)||![f.skillId_1,f.skillId_2].every(id=>id===0||suppressedPassiveSkillIds.includes(id))||
      !Number.isSafeInteger(f.consumeLayerNum)||f.consumeLayerNum<1||!Number.isSafeInteger(f.consumeLayerMaxNum)||
      !Array.isArray(f.elementArr)||!f.elementArr.length||!f.elementArr.every(id=>[150,250,350,450,550,650,750,850,950].includes(id))||
      !['injectElementDataList_1','injectElementDataList_2','injectElementDataEffects'].every(key=>Array.isArray(f[key]))||
      !formulas?.find(formula=>formula.id===f.formulaParams?.fields?.function_1)?.formula.every(item=>item.elementType!==1||[1,2,3].includes(item.targetType)||
        item.targetType===4&&item.typeInt===-1&&Number.isSafeInteger(item.customInt)&&item.customInt<0))return false;
  return [...f.injectElementDataList_1,...f.injectElementDataList_2,...f.injectElementDataEffects.flatMap(row=>row.fields.elements)]
    .every(ref=>{
      if(ref.null)return true;
      const child=nodes.get(`${ref.assetPath}|${ref.localId}`);
      return ['ConfigTDamageElementParams','ConfigTChangePropertyElementParams','ConfigTBuffElementParams'].includes(child?.source.type)||
        supportsCnOwnSpSource({element:child,formulas});
    });
}
export function supportsCnPetBulletCommonMarkPack(element,formulas,nodes){
  if(!supportsCnSourceCommonConsumption(element,formulas,nodes,[],true))return false;
  const f=element.data.fields,refs=[...f.injectElementDataList_1,...f.injectElementDataList_2,
    ...f.injectElementDataEffects.flatMap(row=>row.fields.elements)];
  return refs.every(ref=>ref.null||['fire','wind','light'].includes(resolveCnCommonConsumeSource(
    nodes.get(`${ref.assetPath}|${ref.localId}`),nodes)?.element));
}
export function resolveCnSourceConsumePack({element,inventory,resolveCount,canConsume,admitted,suppressedPassiveSkillIds=[]}){
  const f=element?.data?.fields;
  const querying=typeof resolveCount==='function';
  if(element?.source?.type!=='ConfigTConsumePackElementParams'||f.consumeMode!==0||![0,1,2].includes(f.checkTarget)||![0,1,2].includes(f.executeTarget)||
      typeof admitted!=='boolean'||typeof canConsume!=='boolean'||typeof f.consume!=='boolean'||
      ![f.skillId_1,f.skillId_2].every(id=>id===0||suppressedPassiveSkillIds.includes(id))||
      !Number.isSafeInteger(f.consumeLayerNum)||f.consumeLayerNum<1||!Number.isSafeInteger(f.consumeLayerMaxNum)||
      !Array.isArray(f.elementArr)||!f.elementArr.length||!f.elementArr.every(id=>Number.isSafeInteger(id)&&id>0)||
      !Array.isArray(f.injectElementDataList_1)||!Array.isArray(f.injectElementDataList_2)||!Array.isArray(f.injectElementDataEffects)||
      (querying?inventory!=null:!inventory||typeof inventory!=='object'))throw new Error('通用印记包需要完整来源、共享库存和运行消费标志');
  if(!querying&&f.elementArr.some(id=>!Number.isSafeInteger(inventory[id])||inventory[id]<0))throw new Error('印记库存缺失或无效');
  if(querying)inventory={};
  let selected;
  if(admitted)for(const id of f.elementArr){
    if(querying){const count=resolveCount(id);if(!Number.isSafeInteger(count)||count<0)throw new Error('印记库存查询缺失或无效');inventory[id]=count;}
    if(inventory[id]>=f.consumeLayerNum){selected=id;break;}
  }
  const count=selected==null?0:f.consumeLayerMaxNum>0?Math.min(inventory[selected],f.consumeLayerMaxNum):f.consumeLayerNum;
  const effects=selected==null?f.injectElementDataList_1:[...f.injectElementDataList_2,
    ...f.injectElementDataEffects.filter(row=>row.fields.elementAttr===selected).flatMap(row=>row.fields.elements)];
  if(effects.some(ref=>!ref||typeof ref.null!=='boolean'||!ref.null&&(!ref.assetPath||ref.localId==null)))
    throw new Error('印记包注入分支来源未解析');
  return {elementId:f.elementConfigId,selectedElementId:selected??null,selectedCount:count,
    consumedCount:admitted&&f.consume&&canConsume?count:0,injections:admitted?effects.filter(ref=>!ref.null):[],
    canConsume,admitted,policy:'source-first-available-consume-pack',
    ...(admitted&&(count?f.skillId_2:f.skillId_1)>0?{suppressedPassiveSkillId:count?f.skillId_2:f.skillId_1,
      suppressionPolicy:'uniformly-unwired-second-passive'}:{}),
    ...(querying?{inventory,unreadElementIds:f.elementArr.filter(id=>!Object.prototype.hasOwnProperty.call(inventory,id))}:{})};
}

// SpecialElement's current Resonance/RandomStackElement paths. The Native
// owner supplies the SAME shared-stock reader and declared reference RNG.
export function resolveCnSourceSpecialStack({element,catalog,objects,recentElementId,readCount,randomSample}){
  const f=element?.data?.fields,s=element?.source,kind=f?.specialElementType?.rawValue;
  if(s?.type!=='ConfigTSpecialElementParams'||![8,9].includes(kind)||
      catalog?.kind!=='source-special-runtime-element-catalog'||!isCnRuntimeBuild(catalog.build)||
      !Array.isArray(catalog.resonanceElementIds)||!Array.isArray(catalog.randomStackElementIds)||catalog.randomDispelElementId!==407||
      f.executeTargetType?.rawValue!==0||f.otherResonance!==0||!f.formulaParams?.fields||typeof readCount!=='function')
    throw new Error('特殊调谐需要当前源码枚举/表及实际共享库存');
  const nodes=new Map(objects.map(node=>[`${node.source.assetPath}|${node.source.localId}`,node]));
  const stack=id=>{
    const node=nodes.get(`Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_${id}.asset|0`),profile=resolveCnCommonStackSource(node);
    if(!profile)throw new Error(`特殊调谐缺少实际默认Stack来源：${id}`);
    return {node,profile};
  };
  const counts=new Map();
  const count=id=>{
    stack(id);if(!counts.has(id))counts.set(id,readCount(id));const value=counts.get(id);
    if(!Number.isSafeInteger(value)||value<0||value>5)throw new Error('特殊调谐库存不在来源容量内');return value;
  };
  const random=(origin)=>{
    const rf=origin.data.fields;
    if(origin.source.type!=='ConfigTSpecialElementParams'||rf.specialElementType?.rawValue!==9||rf.intParam1!==1||rf.boolParam1!==false)
      throw new Error('随机调谐仅接当前正向一次且排除满层来源');
    const dispel=nodes.get('Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_407.asset|0');
    if(dispel?.source.type!=='ConfigTImmuneElementParams')throw new Error('随机调谐前置407类型检查缺少来源');
    const candidates=catalog.randomStackElementIds.filter(id=>count(id)<stack(id).profile.maximumStacks);
    if(!candidates.length)return {candidates,selectedElementId:null,randomSample:null};
    const sample=randomSample?.();
    if(!Number.isSafeInteger(sample)||sample<0||sample>=10000)throw new Error('随机调谐需要声明的原生参考随机样本');
    const selectedElementId=candidates[Math.floor(sample*candidates.length/10000)];
    counts.set(selectedElementId,count(selectedElementId)+1);
    return {candidates,selectedElementId,randomSample:sample};
  };
  if(kind===9){const draw=random(element);return {kind,draw,additions:draw.selectedElementId==null?[]:[{
    elementId:draw.selectedElementId,amount:1,recordPlayerResonance:true,skillId:0,element:stack(draw.selectedElementId).node}]};}
  if(f.resonanceRecordType?.rawValue!==0||f.resonanceCompareType?.rawValue!==3||f.compareNum!==5||f.selectResonance!==1||
      f.triggerElementDataList?.length!==1)throw new Error('最近调谐仅接当前Add记录/满层比较/补一层来源');
  if(!recentElementId)return {kind,recentElementId:0,comparisonPassed:false,additions:[]};
  if(!catalog.resonanceElementIds.includes(recentElementId))throw new Error('最近调谐类型不在当前玩家记录表');
  const before=count(recentElementId),comparisonPassed=before===f.compareNum,additions=[];let draw;
  if(comparisonPassed){
    const ref=f.triggerElementDataList[0],child=nodes.get(`${ref.assetPath}|${ref.localId}`);
    if(!child||ref.null)throw new Error('满层调谐缺少实际随机子项UID');
    draw=random(child);
    if(draw.selectedElementId!=null)additions.push({elementId:draw.selectedElementId,amount:1,recordPlayerResonance:true,skillId:0,
      element:stack(draw.selectedElementId).node,sourceSpecialElementId:child.data.fields.elementConfigId});
  }
  additions.push({elementId:recentElementId,amount:1,recordPlayerResonance:false,element:stack(recentElementId).node,
    sourceSpecialElementId:f.elementConfigId});
  return {kind,recentElementId,before,comparisonPassed,draw,additions};
}

export function resolveCnWindConsumeRequest({availableCount,request}) {
  const node=request.consumeElement,f=node?.data?.fields;
  const id=f?.elementConfigId,graded=id===101010218||id===101010220;
  const formulaId=id===101010218?120001:id===101010220?120002:1;
  const limit=id===101010218?2:1;
  if(!Number.isSafeInteger(availableCount)||availableCount<0||availableCount>5||typeof request.admitted!=='boolean'||request.count!=null||
      node?.source?.type!=='ConfigTConsumePackElementParams'||![101010210,101010218,101010220].includes(id)||
      node.source.assetPath!==`Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_${id}.asset`||node.source.localId!=='0'||
      f.consumeMode!==0||f.consume!==true||f.canConsume!==false||f.consumeLayerNum!==1||f.consumeLayerMaxNum!==limit||
      f.checkTarget!==0||f.executeTarget!==0||f.skillId_1!==0||f.skillId_2!==0||f.injectElementDataList_1?.length!==0||
      f.injectElementDataList_2?.length!==1||f.injectElementDataList_2[0].assetPath!=='Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_799.asset'||
      f.injectElementDataList_2[0].localId!=='0'||f.injectElementDataList_2[0].null!==false||
      f.elementArr?.length!==1||f.elementArr[0]!==750||f.formulaParams?.fields?.function_1!==formulaId||f.formulaParams.fields.formulaParamValues[6]!==10000)
    throw new Error('CN wind consume request requires the bound single-wind source and explicit execution admission');
  let gradeCondition=null;
  if(graded) {
    const fp=f.formulaParams.fields,programs=request.formulas?.filter(p=>p.id===formulaId);
    if(!Number.isInteger(request.grade)||request.grade<0||request.grade>6||fp.function_2!==0||fp.formulaParamValues[11]!==6||programs?.length!==1)
      throw new Error('CN special-heavy wind consumption requires grade and native condition formula');
    gradeCondition=evaluateCnNativeFormula({program:programs[0],parameters:fp.formulaParamValues,resolveProperty:p=>{
      if(p.typeInt!==-19||p.targetType!==1||p.prefix!==1||p.isFilter)throw new Error('CN wind consumption grade operand unsupported');
      return request.grade;
    }});
    if(![0,1].includes(gradeCondition.value))throw new Error('CN wind consumption grade condition must be boolean');
  }
  return {...request,...(graded?{gradeCondition}:{}),element:'wind',count:request.admitted&&gradeCondition?.value!==0&&availableCount>=f.consumeLayerNum?Math.min(availableCount,f.consumeLayerMaxNum):0,
    sourceIdentity:{asset:node.source.assetPath,localId:node.source.localId}};
}

export function isCnPetMarkSource(event,petRuntime) {
  const cast=event.actionId==null&&petRuntime?.casts.get(event.nativePetCastId);
  return cast&&cast.instanceId===event.nativePetInstanceId&&cast.ownerActorId===event.actorId&&event.timeMs>=cast.startedAtMs;
}

function markTransitionOrigin(event) {
  return {sourceActionId:event.actionId,sourceActorId:event.actorId,
    ...(event.nativePetCastId?{nativePetCastId:event.nativePetCastId,nativePetInstanceId:event.nativePetInstanceId}:{})};
}

export function compileCnWindMarkGains({scenario,gains,binding,consumptions=[],requests=[],playerSwitchState=null,petRuntime}) {
  if(!binding) {
    if(requests.length) throw new Error('CN wind consume requests require the shared wind state');
    return {transitions:[],journal:[],resolvedConsumptions:[]};
  }
  if(binding.storageScope!=null&&binding.storageScope!=='team')throw new Error('CN wind marks use one shared team storage');
  for(const gain of gains) if(!scenario.actors.some(a=>a.id===gain.actorId)||
      !isCnPetMarkSource(gain,petRuntime)&&!scenario.actions.some(a=>a.id===gain.actionId&&a.actorId===gain.actorId))
    throw new Error('CN wind gain source actor/action mismatch');
  const automaticDecay=binding.policy==='source-admitted-with-stack-decay-reference';
  const decay=automaticDecay||binding.policy==='admitted-acquisition-with-decay-updates';
  if((!decay&&binding.policy!=='admitted-acquisition-before-first-decay')||binding.initialWindCount!==0||!decay&&scenario.time.durationMs>=40000)
    throw new Error('CN automatic wind gains require initially empty marks and a window shorter than first decay');
  if(decay&&!automaticDecay&&!Array.isArray(binding.updates)) throw new Error('CN mark decay requires explicit native updates');
  if(automaticDecay&&binding.updates!=null)throw new Error('原生印记时钟不能混入手动更新');
  const decayClock=automaticDecay?createCnSharedStackDecayReference({scenario,clock:binding.clock,element:'wind'}):null;
  let count=0,elapsed=0n,lastGain=null;
  const transitions=[],journal=[],resolvedConsumptions=[];
  const refundObserver=createCnWindConsumeObserver();
  const observerEvents=[...(binding.refundObserver?.lifecycleEvents??[])];
  const observerClock=binding.refundObserver?.clock;
  if(observerClock) {
    if(observerClock.policy!=='stationary-unscaled-reference'||observerClock.phaseOrder!=='after-source-events'||
        !Number.isSafeInteger(scenario.time.durationMs)||scenario.time.durationMs<0||
        !Number.isSafeInteger(observerClock.stepMs)||observerClock.stepMs<1||observerClock.stepMs>1000||
        observerEvents.some(e=>['listener-update','listener-late-update'].includes(e.kind)))
      throw new Error('CN wind listener reference clock requires step, explicit phase order and no manual updates');
    for(let i=1;i*observerClock.stepMs<=scenario.time.durationMs;i++)for(const [actorIndex,actor] of scenario.actors.entries()) {
      const base={actorId:actor.id,timeMs:i*observerClock.stepMs};
      const path=[scenario.actions.length+1,i,actorIndex];
      observerEvents.push({...base,id:`wind-listener-clock:${i}:${actor.id}:update`,kind:'listener-update',
        sourceSequencePath:[...path,0],admitted:true,deltaSeconds:cnElementUpdateDelta(observerClock,base.timeMs,observerClock.stepMs/1000),timeScale:1});
      observerEvents.push({...base,id:`wind-listener-clock:${i}:${actor.id}:late`,kind:'listener-late-update',sourceSequencePath:[...path,1]});
    }
  }
  const singleActor=binding.refundObserver?.controllingActorPolicy==='single-actor-reference';
  const switching=binding.refundObserver?.controllingActorPolicy==='source-player-switch-state-reference';
  if(binding.refundObserver?.admissionPolicy!=null&&binding.refundObserver.admissionPolicy!=='no-extra-immunity-reference')
    throw new Error('CN wind refund admission policy unsupported');
  if(binding.refundObserver?.controllingActorPolicy!=null&&(!singleActor&&!switching||scenario.actors.length!==1||
      binding.refundObserver.controllingActorByConsumptionId!=null||switching&&!playerSwitchState||!switching&&playerSwitchState?.worldUpdatePhase))
    throw new Error('CN single-actor controlling policy requires one actor without manual control mapping');
  const refundReceipts=binding.refundObserver?.injectionReceipts??[];
  const automaticRefund=binding.refundObserver?.injectionPolicy==='native-synchronous-execute';
  if(binding.refundObserver?.injectionPolicy!=null&&!automaticRefund||automaticRefund&&refundReceipts.length)
    throw new Error('CN wind refund injection policy requires native synchronous execution without manual receipts');
  for(const r of refundReceipts) if(!r.id||!r.triggerId||typeof r.admitted!=='boolean'||
      !Number.isInteger(r.timeMs)||r.timeMs<0||r.timeMs>scenario.time.durationMs||
      !Array.isArray(r.sourceSequencePath)||!r.sourceSequencePath.length||!r.sourceSequencePath.every(n=>Number.isSafeInteger(n)&&n>=0))
    throw new Error('CN wind refund injection requires admitted execution receipt and source order');
  if(refundReceipts.length||automaticRefund) {
    const leaf=binding.refundObserver.stackSource,f=leaf?.data?.fields;
    if(leaf?.source?.assetPath!=='Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_750.asset'||leaf.source.localId!=='0'||
        leaf.source.type!=='ConfigTStackElementParams'||f?.elementConfigId!==750||f.combineType?.rawValue!==4||f.combineNumber!==5||
        f.baseIntParams?.[0]!==1||f.baseIntParams?.[1]!==5||f.formulaParams?.fields?.function_1!==1||f.formulaParams.fields.formulaParamValues[6]!==10000)
      throw new Error('CN wind refund injection requires current wind stack source');
  }
  for(const e of observerEvents) if(!['listener-apply','listener-remove','listener-update','listener-late-update'].includes(e.kind)||!e.id||
      !Number.isInteger(e.timeMs)||e.timeMs<0||e.timeMs>scenario.time.durationMs||
      !Array.isArray(e.sourceSequencePath)||!e.sourceSequencePath.length||!e.sourceSequencePath.every(n=>Number.isSafeInteger(n)&&n>=0))
    throw new Error('CN wind refund lifecycle requires execution time and source order');
  const updates=decay&&!automaticDecay?binding.updates:[];
  for(const u of updates) if(!u.id||!Number.isInteger(u.timeMs)||u.timeMs<0||u.timeMs>scenario.time.durationMs||
      !Number.isFinite(Math.fround(u.deltaSeconds))||u.deltaSeconds<0||typeof u.admitted!=='boolean'||
      !Array.isArray(u.sourceSequencePath)||!u.sourceSequencePath.length||!u.sourceSequencePath.every(n=>Number.isSafeInteger(n)&&n>=0))
    throw new Error('CN mark decay update requires identity, admitted delta and source sequence');
  for(const c of consumptions) if(c.element!=='wind'||!Number.isSafeInteger(c.count)||c.count<0||c.count>5||
      !Number.isInteger(c.timeMs)||c.timeMs<0||c.timeMs>scenario.time.durationMs||!c.id||
      !c.sourceIdentity?.asset||typeof c.sourceIdentity.localId!=='string'||
      !Array.isArray(c.sourceSequencePath)||!c.sourceSequencePath.length||!c.sourceSequencePath.every(n=>Number.isSafeInteger(n)&&n>=0))
    throw new Error('CN wind consumption requires executed count and ordered source identity');
  for(const r of requests) if(!r.id||!Number.isInteger(r.timeMs)||r.timeMs<0||r.timeMs>scenario.time.durationMs||
      !scenario.actions.some(a=>a.id===r.actionId&&a.actorId===r.actorId)||!Array.isArray(r.sourceSequencePath)||
      !r.sourceSequencePath.length||!r.sourceSequencePath.every(n=>Number.isSafeInteger(n)&&n>=0))
    throw new Error('CN wind consume request requires action and source position');
  const ordered=[...gains.map(g=>({...g,kind:'gain'})),...updates.map(u=>({...u,kind:'update'})),...consumptions.map(c=>({...c,kind:'consume'})),
    ...requests.map(r=>({...r,kind:'consume-request'})),...observerEvents,...refundReceipts.map(r=>({...r,kind:'refund-injection'}))]
    .sort((a,b)=>a.timeMs-b.timeMs||compareSourceSequencePaths(a.sourceSequencePath,b.sourceSequencePath));
  const seen=new Set(),positions=new Set();
  const advanceDecay=(timeMs,path)=>{
    if(!decayClock)return;
    const result=decayClock.advance(timeMs,path,count);count=result.count;elapsed=decayClock.elapsed;
    for(const row of result.decays){
      if(!lastGain)throw new Error('风印记衰减缺少实际获得来源');
      transitions.push({...row,...markTransitionOrigin(lastGain),
        sourceIdentity:{asset:lastGain.sourceIdentity.assetPath,localId:lastGain.sourceIdentity.localId}});
      journal.push({...row,before:row.count+1,after:row.count});
    }
  };
  for(let eventIndex=0;eventIndex<ordered.length;eventIndex++) {
    let gain=ordered[eventIndex];
    advanceDecay(gain.timeMs,gain.sourceSequencePath);
    const position=`${gain.timeMs}|${gain.sourceSequencePath.join('.')}`;
    if(seen.has(gain.id)||positions.has(position)) throw new Error('CN mark events require unique identity and source position');
    seen.add(gain.id);positions.add(position);
    if(gain.kind==='listener-apply') {
      if(!scenario.actions.some(a=>a.id===gain.actionId&&a.actorId===gain.actorId))throw new Error('CN wind refund listener owner mismatch');
      refundObserver.apply(gain);continue;
    }
    if(gain.kind==='listener-remove') {refundObserver.remove(gain.listenerId);continue;}
    if(gain.kind==='listener-update'||gain.kind==='listener-late-update') {
      if(!scenario.actors.some(a=>a.id===gain.actorId))throw new Error('CN wind listener clock actor mismatch');
      if(gain.kind==='listener-update')refundObserver.update(gain);
      else refundObserver.lateUpdate(gain);
      continue;
    }
    if(gain.kind==='refund-injection') {
      const trigger=refundObserver.triggers.find(t=>t.id===gain.triggerId);
      if(!trigger||trigger.status!=='pending-element-injection')throw new Error('CN wind refund receipt must follow one unconsumed trigger');
      const before=count;
      trigger.status=gain.admitted?'injected':'injection-rejected';
      trigger.injectionReceiptId=gain.id;trigger.injectionTimeMs=gain.timeMs;
      if(gain.admitted) {
        count=Math.min(5,count+trigger.amount);elapsed=0n;decayClock?.reset(gain.timeMs);
        lastGain={...gain,actorId:trigger.actorId,actionId:trigger.actionId,sourceIdentity:binding.refundObserver.stackSource.source};
        transitions.push({id:gain.id,element:'wind',count,timeMs:gain.timeMs,sourceActionId:trigger.actionId,sourceActorId:trigger.actorId,
          sourceSequencePath:gain.sourceSequencePath,sourceIdentity:{asset:lastGain.sourceIdentity.assetPath,localId:lastGain.sourceIdentity.localId}});
      }
      journal.push({...gain,actorId:trigger.actorId,actionId:trigger.actionId,element:'wind',amount:trigger.amount,before,after:count});
      continue;
    }
    if(gain.kind==='consume-request') {
      gain=resolveCnWindConsumeRequest({availableCount:count,request:gain});
      if(gain.count) resolvedConsumptions.push(gain);
    }
    if(gain.kind==='consume'||gain.kind==='consume-request') {
      if(gain.count>count) throw new Error('CN wind consumption exceeds available marks');
      const before=count;count-=gain.count;
      if(gain.count) transitions.push({id:`consume:${gain.id}`,element:'wind',count,timeMs:gain.timeMs,
        ...markTransitionOrigin(gain),sourceIdentity:gain.sourceIdentity,sourceSequencePath:gain.sourceSequencePath});
      journal.push({...gain,before,after:count,elapsedSeconds:qToNumber(elapsed)});
      if(binding.refundObserver&&gain.count) {
        const control=switching?resolveCnPlayerControlAt(playerSwitchState,gain.timeMs,gain.sourceSequencePath):null;
        if(control)journal.push({kind:'player-control-at-consumption',id:gain.id,timeMs:gain.timeMs,...control});
        const triggers=refundObserver.consume({id:gain.id,oldPoint:before,newPoint:count,
          timeMs:gain.timeMs,sourceSequencePath:gain.sourceSequencePath,
          ...(control?{controllingActorId:control.actorId,controllingEntityId:control.entityId,controlSource:'source-player-switch-state-reference'}:
            {controllingActorId:singleActor?scenario.actors[0].id:binding.refundObserver.controllingActorByConsumptionId?.[gain.id]})});
        if(automaticRefund) {
          const receipts=triggers.map((trigger,index)=>{
            const reference=binding.refundObserver.admissionPolicy==='no-extra-immunity-reference';
            if(reference&&Object.keys(binding.refundObserver.admissionByTriggerId??{}).length)
              throw new Error('CN refund reference cannot mix explicit admission overrides');
            const admitted=reference?true:binding.refundObserver.admissionByTriggerId?.[trigger.id];
            if(typeof admitted!=='boolean')throw new Error('CN synchronous refund requires explicit injection admission');
            return {kind:'refund-injection',id:`${trigger.id}:injection`,triggerId:trigger.id,admitted,
              timeMs:gain.timeMs,sourceSequencePath:[...gain.sourceSequencePath,index],executionPolicy:'native-synchronous-execute'};
          });
          const next=ordered[eventIndex+1];
          if(next&&receipts.some(r=>r.timeMs===next.timeMs&&compareSourceSequencePaths(r.sourceSequencePath,next.sourceSequencePath)>=0))
            throw new Error('CN synchronous refund child source position collides with scheduled events');
          ordered.splice(eventIndex+1,0,...receipts);
        }
      }
      continue;
    }
    if(gain.kind==='update') {
      const before=count;
      if(count>0&&gain.admitted) {
        elapsed+=qFromFloat(Math.fround(gain.deltaSeconds));
        if(elapsed>=qFromInt(40)) {
          count--;elapsed=0n;
          transitions.push({id:`decay:${gain.id}`,element:'wind',count,timeMs:gain.timeMs,
            ...markTransitionOrigin(lastGain),sourceIdentity:{asset:lastGain.sourceIdentity.assetPath,localId:lastGain.sourceIdentity.localId},
            sourceSequencePath:gain.sourceSequencePath});
        }
      }
      journal.push({...gain,before,after:count,elapsedSeconds:qToNumber(elapsed)});continue;
    }
    const admitted=binding.admissionById?.[gain.id];
    if(typeof admitted!=='boolean') throw new Error('CN wind gain requires native admission for every own-injection receipt');
    const before=count;
    if(!admitted) {journal.push({...gain,admitted,before,after:count});continue;}
    count=resolveCnCommonMarkGainCount('wind',count,gain.amount);
    elapsed=0n;lastGain=gain;decayClock?.reset(gain.timeMs);
    transitions.push({id:gain.id,element:'wind',count,timeMs:gain.timeMs,...markTransitionOrigin(gain),
      sourceSequencePath:gain.sourceSequencePath,sourceIdentity:{asset:gain.sourceIdentity.assetPath,localId:gain.sourceIdentity.localId}});
    journal.push({...gain,admitted,before,after:count});
  }
  advanceDecay(scenario.time.durationMs,binding.endSourceSequencePath);
  return {storageScope:'team',transitions,journal:journal.map(entry=>({...entry,storageScope:'team'})),resolvedConsumptions,
    refundTriggers:refundObserver.triggers,refundObserverJournal:refundObserver.journal,
    ...(observerClock?{refundClock:{...clockMetadata(observerClock),timeScalePolicy:observerClock.localTimeScaleAt?'source-cull-local-scale-reference':'unit-scale-reference',timeScale:1,basis:'scenario-reference'}}:{}),
    ...(switching?{controllingActorPolicy:'source-player-switch-state-reference'}:singleActor?{controllingActorPolicy:'single-actor-reference'}:{})};
}

// A source with the shared decay clock can observe past first decay. Keep the
// legacy short-window reference bounded when no decay was declared.
export function supportsCnSimpleMarkAcquisitionScope(scenario,binding){
  return binding?.initialFireCount===0&&(binding.policy==='source-admitted-with-stack-decay-reference'||
    binding.policy==='source-admitted-before-first-decay-reference'&&scenario.time.durationMs<40000);
}

// Special wind consumption and light after-damage behavior retain their
// existing dedicated compilers.
export function compileCnSimpleMarkAcquisitions({scenario,gains=[],binding,consumptions=[],petRuntime}) {
  if(!gains.length&&!consumptions.length)return {transitions:[],journal:[]};
  const decay=binding?.policy==='source-admitted-with-stack-decay-reference';
  if(!supportsCnSimpleMarkAcquisitionScope(scenario,binding))
    throw new Error('CN common acquisitions require declared empty short-window source state');
  const counts=new Map(),transitions=[],journal=[],seen=new Set(),clocks=new Map(),lastGains=new Map();
  const advance=(element,timeMs,path)=>{
    if(!decay)return;
    if(!clocks.has(element))clocks.set(element,createCnSharedStackDecayReference({scenario,clock:binding.clock,element}));
    const result=clocks.get(element).advance(timeMs,path,counts.get(element)??0);counts.set(element,result.count);
    for(const row of result.decays){
      const source=lastGains.get(element);if(!source)throw new Error('共同印记衰减缺少实际获得来源');
      transitions.push({...row,...markTransitionOrigin(source),
        sourceIdentity:{asset:source.sourceIdentity.assetPath,localId:source.sourceIdentity.localId}});
      journal.push({...row,before:row.count+1,after:row.count,storageScope:'team'});
    }
  };
  const ordered=[...gains.map(event=>({...event,kind:'gain'})),...consumptions.map(event=>({...event,kind:'consume'}))]
    .sort((a,b)=>a.timeMs-b.timeMs||compareSourceSequencePaths(a.sourceSequencePath,b.sourceSequencePath));
  for(const gain of ordered){
    const initial=binding.initialCounts?.[gain.element]??(gain.element==='fire'?binding.initialFireCount:gain.element==='thunder'?binding.initialThunderCount:undefined);
    if(!['fire','thunder','ice','dark','wood','earth','water','light'].includes(gain.element)||initial!==0||!gain.id||seen.has(gain.id)||!Number.isSafeInteger(gain.timeMs)||gain.timeMs<0||
        gain.timeMs>scenario.time.durationMs||!Array.isArray(gain.sourceSequencePath)||!gain.sourceSequencePath.length||
        !gain.sourceSequencePath.every(value=>Number.isSafeInteger(value)&&value>=0)||!gain.sourceIdentity?.assetPath||typeof gain.sourceIdentity.localId!=='string'||
        !isCnPetMarkSource(gain,petRuntime)&&!scenario.actions.some(action=>action.id===gain.actionId&&action.actorId===gain.actorId))
      throw new Error('CN simple mark acquisition requires an admitted source action and supported resource');
    seen.add(gain.id);
    advance(gain.element,gain.timeMs,gain.sourceSequencePath);
    const before=counts.get(gain.element)??0;
    if(gain.kind==='consume'&&(!Number.isSafeInteger(gain.count)||gain.count<0||gain.count>before))throw new Error('CN shared mark consumption exceeds available resource');
    const after=gain.kind==='gain'?resolveCnCommonMarkGainCount(gain.element,before,gain.amount):before-gain.count;
    counts.set(gain.element,after);
    if(gain.kind==='gain'){clocks.get(gain.element)?.reset(gain.timeMs);lastGains.set(gain.element,gain);}
    transitions.push({id:gain.id,element:gain.element,count:after,timeMs:gain.timeMs,...markTransitionOrigin(gain),
      sourceSequencePath:gain.sourceSequencePath,
      sourceIdentity:{asset:gain.sourceIdentity.assetPath,localId:gain.sourceIdentity.localId}});
    journal.push({...gain,before,after,storageScope:'team'});
  }
  for(const element of counts.keys())advance(element,scenario.time.durationMs,binding.endSourceSequencePath);
  transitions.sort((a,b)=>a.timeMs-b.timeMs||compareSourceSequencePaths(a.sourceSequencePath,b.sourceSequencePath));
  journal.sort((a,b)=>a.timeMs-b.timeMs||compareSourceSequencePaths(a.sourceSequencePath,b.sourceSequencePath));
  return {transitions,journal};
}

export function compileCnLightConsumeRequests({scenario,transitions=[],requests=[],gains=[],binding}) {
  const resolvedConsumptions=[],generatedTransitions=[],journal=[],seen=new Set(),positions=new Set();
  const decay=binding?.policy==='admitted-acquisition-with-decay-updates';
  const automaticDecay=decay&&binding.clock!=null;
  if(binding?.clock!=null&&(!automaticDecay||binding.clock.policy!=='stationary-unscaled-reference'||!Number.isSafeInteger(binding.clock.stepMs)||
      binding.clock.stepMs<1||binding.clock.stepMs>1000||binding.updates!=null))
    throw new Error('CN light decay reference clock requires stepMs 1..1000 without manual updates');
  if(binding&&((!decay&&binding.policy!=='admitted-acquisition-before-first-decay')||binding.initialLightCount!==0||!decay&&scenario.time.durationMs>=40000||transitions.some(t=>t.element==='light')))
    throw new Error('CN automatic light gains require initially empty short-window state without manual light snapshots');
  const updates=automaticDecay?Array.from({length:Math.floor(scenario.time.durationMs/binding.clock.stepMs)},(_,i)=>({
    id:`light-decay-clock:${i}`,timeMs:(i+1)*binding.clock.stepMs,deltaSeconds:binding.clock.stepMs/1000,admitted:true,
    sourceSequencePath:[scenario.actions.length,0,i]})):decay?binding.updates:[];
  if(decay) {
    const s=binding.decaySource,f=s?.data?.fields,info=f?.layerInfoList?.[0]?.fields;
    if(!Array.isArray(updates)||s?.source.assetPath!=='Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_950.asset'||s.source.localId!=='0'||
        f.elementConfigId!==950||f.layerInfoList?.length!==1||info.layerDisperseTime?._serializedValue!=='2621440'||info.layerDisperse!==1)
      throw new Error('CN light decay requires current 40-second layer source and native updates');
  }
  if(!requests.length&&!gains.length&&!updates.length) return {resolvedConsumptions,transitions:generatedTransitions,journal};
  let count=0,elapsed=0n,lastGain=null,lastResetMs=0,lastUpdateMs=0;
  const ordered=[...transitions.filter(t=>t.element==='light').map(t=>({...t,kind:'state'})),...requests.map(r=>({...r,kind:'request'})),...gains.map(g=>({...g,kind:'gain'})),...updates.map(u=>({...u,kind:'decay-update'}))]
    .sort((a,b)=>a.timeMs-b.timeMs||compareSourceSequencePaths(a.sourceSequencePath,b.sourceSequencePath));
  for(const event of ordered) {
    const position=`${event.timeMs}|${event.sourceSequencePath?.join('.')}`;
    if(!event.id||seen.has(event.id)||positions.has(position)||!Number.isInteger(event.timeMs)||event.timeMs<0||event.timeMs>scenario.time.durationMs||
        !Array.isArray(event.sourceSequencePath)||!event.sourceSequencePath.length||!event.sourceSequencePath.every(n=>Number.isSafeInteger(n)&&n>=0))
      throw new Error('CN light state requires unique ordered source events');
    seen.add(event.id);positions.add(position);
    if(event.kind==='decay-update') {
      if(!Number.isFinite(event.deltaSeconds)||event.deltaSeconds<0||typeof event.admitted!=='boolean') throw new Error('CN light decay update requires admitted native delta');
      const before=count;
      const deltaSeconds=automaticDecay?cnElementUpdateDelta(binding.clock,event.timeMs,Math.max(0,event.timeMs-Math.max(lastUpdateMs,lastResetMs))/1000):event.deltaSeconds;
      lastUpdateMs=event.timeMs;
      if(count>0&&event.admitted) {
        elapsed+=qFromFloat(Math.fround(deltaSeconds));
        if(elapsed>=qFromInt(40)) {
          count--;elapsed=0n;
          generatedTransitions.push({id:`decay:${event.id}`,element:'light',count,timeMs:event.timeMs,sourceActionId:lastGain.actionId,
            sourceActorId:lastGain.actorId,sourceSequencePath:event.sourceSequencePath,
            sourceIdentity:{asset:lastGain.sourceIdentity.assetPath,localId:lastGain.sourceIdentity.localId}});
        }
      }
      journal.push({id:event.id,kind:event.kind,timeMs:event.timeMs,before,after:count,elapsedSeconds:qToNumber(elapsed)});continue;
    }
    if(event.kind==='gain') {
      const admitted=binding?.admissionById?.[event.id];
      if(typeof admitted!=='boolean'||event.amount!==1||!scenario.actions.some(a=>a.id===event.actionId&&a.actorId===event.actorId)||
          event.sourceIdentity?.assetPath!=='Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_950.asset'||event.sourceIdentity.localId!=='0')
        throw new Error('CN light gain requires bound source and explicit mark admission');
      const before=count;if(admitted) {count=Math.min(5,count+1);elapsed=0n;lastGain=event;lastResetMs=event.timeMs;}
      if(admitted) generatedTransitions.push({id:event.id,element:'light',count,timeMs:event.timeMs,sourceActionId:event.actionId,
        sourceActorId:event.actorId,sourceSequencePath:event.sourceSequencePath,sourceIdentity:{asset:event.sourceIdentity.assetPath,localId:event.sourceIdentity.localId}});
      journal.push({id:event.id,kind:'gain',timeMs:event.timeMs,before,admitted,after:count});continue;
    }
    if(event.kind==='state') {
      if(!Number.isInteger(event.count)||event.count<0||event.count>5) throw new Error('CN light count outside source capacity');
      count=event.count;continue;
    }
    const o=event.consumeElement,f=o?.data?.fields;
    if(!scenario.actions.some(a=>a.id===event.actionId&&a.actorId===event.actorId)||o?.source.type!=='ConfigTConsumePackElementParams'||
        o.source.assetPath!=='Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_101010209.asset'||o.source.localId!=='0'||f.elementConfigId!==101010209||
        f.consumeMode!==0||f.consume!==true||f.canConsume!==false||f.consumeLayerNum!==1||f.consumeLayerMaxNum!==1||f.checkTarget!==0||f.executeTarget!==0||
        f.skillId_1!==0||f.skillId_2!==0||f.elementArr?.length!==1||f.elementArr[0]!==950||f.injectElementDataList_1?.length!==0||
        f.injectElementDataList_2?.length!==1||f.injectElementDataList_2[0].assetPath!=='Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_999.asset'||
        f.injectElementDataList_2[0].localId!=='0'||f.formulaParams?.fields.function_1!==1||f.formulaParams.fields.formulaParamValues[6]!==10000)
      throw new Error('CN light consume requires current single-light source');
    const before=count,amount=count>0?1:0;
    count-=amount;
    if(amount) {
      const sourceIdentity={asset:o.source.assetPath,localId:o.source.localId};
      resolvedConsumptions.push({...event,element:'light',count:amount,sourceIdentity});
      generatedTransitions.push({id:`consume:${event.id}`,element:'light',count,timeMs:event.timeMs,sourceActionId:event.actionId,
        sourceActorId:event.actorId,sourceIdentity,sourceSequencePath:event.sourceSequencePath});
    }
    journal.push({id:event.id,timeMs:event.timeMs,before,consumed:amount,after:count});
  }
  return {resolvedConsumptions,transitions:generatedTransitions,journal,
    ...(automaticDecay?{clock:{...binding.clock,ordering:'after-action-events',quantization:'float32-delta-to-Q16'}}:{})};
}

// TimeTriggerHandler.UpdateLoopEvent 161e0b0: duration > interval *
// (Count + !TimeExeFirstFrame), one attempt per Update. The attempt counter
// advances before CanTrigger, including a rejected trigger. No catch-up loop.
export function compileCnFireTimerUpdates(updates) {
  if (!Array.isArray(updates)) throw new TypeError('CN native timer updates required');
  let count=0,lastTime=-1,lastElapsed=-1n;
  const ticks=[],attempts=[];
  for (const update of updates) {
    if (!Number.isInteger(update.timeMs)||update.timeMs<=lastTime ||
        typeof update.elapsedRawQ16!=='string'||!/^\d+$/.test(update.elapsedRawQ16)||
        typeof update.active!=='boolean'||typeof update.canTrigger!=='boolean')
      throw new TypeError('CN timer requires ordered update clocks, Q16 elapsed time, active and condition result');
    const elapsed=BigInt(update.elapsedRawQ16);
    if (elapsed<lastElapsed) throw new Error('CN timer reset requires a new instance');
    lastTime=update.timeMs;lastElapsed=elapsed;
    if (!update.active || elapsed<=BigInt(count+1)*65536n) continue;
    count++;
    attempts.push({timeMs:update.timeMs,count,triggered:update.canTrigger});
    if (update.canTrigger) ticks.push(update.timeMs);
  }
  return {ticks,attempts,count};
}
// Events represent individual native executions, not guessed trigger counts.
// Timing and damage context must be supplied by the source action compiler.
export function compileCnMarkEvents({scenario,consumptions=[],periodicWindows=[],holdingExecutions=[],elementPropertyIds={},propertyTagSource,elementSources=[],elementClock,lightStateTransitions=[],petRuntime}) {
  if(propertyTagSource!=null&&propertyTagSource!=='element-types') throw new Error('CN mark property tag source policy unsupported');
  const commands=[],packets=[],supersededDamageHits=[],seen=new Set(),buffInstances=new Map(),lightTickPositions=new Set(),lightAdditionalHitSchedules=[];
  const petSpRecoveries=[];
  function validate(event) {
    if (!event.id || seen.has(event.id) || !Number.isInteger(event.timeMs) || event.timeMs<0 ||
        !isCnPetMarkSource(event,petRuntime)&&!scenario.actions.some(a=>a.id===event.actionId && a.actorId===event.actorId) ||
        !event.sourceIdentity?.asset || typeof event.sourceIdentity.localId!=='string' ||
        !Array.isArray(event.sourceSequencePath) || !event.sourceSequencePath.length ||
        !event.sourceSequencePath.every(n=>Number.isSafeInteger(n)&&n>=0))
      throw new TypeError('CN mark execution requires unique identity, actor action and native sequence');
    seen.add(event.id);
    return resolveCnPetOutput(event,petRuntime);
  }
  function damagePacket(event,kind,timeMs,count,ratio,context,ordinal) {
    const mode=kind==='light-real'?'real':'overlimit';
    if (!context || context.mode!==mode) throw new TypeError(`CN mark damage requires bound ${mode} context`);
    const [leafId,elementType,armerPenetration]=kind==='light-real'?[996,0,-1]:kind==='fire-dot'?[197,1,5000]:
      kind==='light-held'?[951,8,-1]:leaves[event.element];
    const up=elementPropertyIds[`element-up:${CN_MARK_ELEMENT_NAMES[elementType]}`],down=elementPropertyIds[`element-down:${CN_MARK_ELEMENT_NAMES[elementType]}`];
    let elementProperties={};
    if(mode!=='real'&&(up!=null||down!=null)){
      if(!Number.isSafeInteger(up)||!Number.isSafeInteger(down))
        throw new Error('CN mark damage element properties require both current battle_info bindings');
      // A shared context may come from another element's parent skill. Like
      // elementType, these selectors belong to this actual damage leaf.
      elementProperties={elementPropertyId:up,elementDownPropertyId:down};
    }
    let sourceTags,sourceDamageEventsEnabled;
    if(propertyTagSource==='element-types') {
      const matches=elementSources.filter(o=>o.source?.assetPath===`Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_${leafId}.asset`&&o.source.localId==='0');
      const fields=matches[0]?.data?.fields;
      if(context.propertyTags!=null||matches.length!==1||fields?.elementConfigId!==leafId||!Array.isArray(fields.types)||
          !fields.types.every(t=>Number.isSafeInteger(t)&&t>=0)||fields.damageType?.rawValue!==(mode==='real'?6:10))
        throw new Error('CN mark tags require exact current damage leaf without manual tags');
      sourceTags=[...fields.types];
      sourceDamageEventsEnabled=fields.ignoreDamageEvent===false;
    }
    const pet=resolveCnPetOutput(event,petRuntime);
    const damage={...context,...elementProperties,...(sourceTags?{propertyTags:sourceTags}:{}),
      attackRatioBasisPoints:ratio*count,damageType:mode==='real'?6:10,elementType,armerPenetration,elementCalFactor:10000};
    packets.push({hitKey:`cn-mark:${event.id}:${kind}:${ordinal}`,actionId:event.actionId,actorId:event.actorId,
      targetId:scenario.enemy.id,timeMs,sourceIdentity:{asset:`Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_${leafId}.asset`,localId:'0',
        ...(pet?{...pickCnPetOutputIdentity(event),attackerEntityId:pet.instance.id,selfEntityId:pet.instance.id,
          sourceEntityId:pet.instance.id,nativeSkillId:pet.cast.controlId,skillLevel:pet.cast.ownedLevel}:{}),
        ...(Number.isSafeInteger(event.skillId)?{skillId:event.skillId}:{}),
        ...(event.causedByHitKey?{causedByHitKey:event.causedByHitKey,acquisitionId:event.acquisitionId,nativeSkillId:event.skillId}:{}),
        ...(sourceTags?{propertyTagSource:'element-types'}:{})},
      triggerSourceIdentity:event.sourceIdentity,
      sourceSequencePath:[...event.sourceSequencePath,ordinal],
      damage:pet?bindCnPetDamagePanel(damage,pet.instance,elementType):damage,
      ...(sourceDamageEventsEnabled==null?{}:{sourceDamageEventsEnabled}),generatedMarkEvent:true,generatedMarkKind:kind,generatedMarkElement:event.element});
  }
  function periodic(event,count,ratio,interval,duration,context,kind) {
    const {firstTickTimeMs,endTimeMs}=event;
    if (!Number.isInteger(firstTickTimeMs) || firstTickTimeMs<event.timeMs ||
        firstTickTimeMs>event.timeMs+interval || !Number.isInteger(endTimeMs) ||
        endTimeMs<event.timeMs || endTimeMs>event.timeMs+duration ||
        typeof event.includeEndTick!=='boolean')
      throw new TypeError('CN periodic window requires explicit native first tick, end and boundary policy');
    if (kind==='fire-dot' && firstTickTimeMs===event.timeMs)
      throw new Error('CN fire periodic trigger does not execute on its first frame');
    let ordinal=1;
    for (let t=firstTickTimeMs;t<endTimeMs || (event.includeEndTick && t===endTimeMs);t+=interval) {
      if (t>scenario.time.durationMs) break;
      damagePacket(event,kind,t,count,ratio,context,ordinal++);
    }
  }
  const orderedConsumptions=[...consumptions].sort((a,b)=>a.timeMs-b.timeMs || compareSourceSequencePaths(a.sourceSequencePath,b.sourceSequencePath));
  for (const event of orderedConsumptions) {
    const pet=validate(event);
    const definition=resolveCnCommonMarkConsumption(event.element,event.count);
    if (!definition.commonDamage) continue;
    const container=elementSources.find(object=>object.source.assetPath===event.sourceIdentity.asset&&object.source.localId===event.sourceIdentity.localId);
    if(container?.source.type==='ConfigTBuffElementParams'&&commonConsumeSources[container.data.fields.elementConfigId]){
      const fields=container.data.fields;
      // AliveElementSystem registers the Buff before Execute injects its
      // non-owned children. Damage callbacks can see the actual parent,
      // independently of the longer child debuffs and the shared inventory.
      if(!elementClock||!Number.isSafeInteger(fields.time)||fields.time<0||fields.combineType?.rawValue!==1||fields.combineNumber!==0||
          fields.snapshot!==false||fields.clearType?.rawValue!==0||fields.executeTargetType?.rawValue!==0)
        throw new Error('印记消费容器需要当前独立实例与原生更新时钟');
      const lifetime=resolveCnElementReferenceLifetime({scenario,timeMs:event.timeMs,totalMs:fields.time,clock:elementClock});
      const command={id:`cn-mark:${event.id}:container`,effectId:`cn-mark-container:${event.id}`,
        effectName:fields.elementNameVS?.value??String(fields.elementConfigId),operation:'apply',
        sourceActionId:event.actionId,sourceActorId:event.actorId,targetKind:'enemy',targetId:scenario.enemy.id,
        timeMs:event.timeMs,durationMs:scenario.time.durationMs-event.timeMs+1,sourceSequencePath:[...event.sourceSequencePath],
        stackMode:'replace',maxStacks:1,stackDelta:1,modifiers:[],tags:['cn-native-consume-container'],
        generatedVerified:true,sourceStatus:'verified-battle-effect-generated',appliedToCalculators:true,
        sourceIdentity:{...event.sourceIdentity,elementConfigId:fields.elementConfigId,elementLifetime:lifetime.reference,
          sourceSequencePath:[...event.sourceSequencePath],sameFrameVisibility:'strict-source-sequence'}};
      commands.push(command);
      if(lifetime.reference.expiresAtMs!=null){
        const timeMs=lifetime.reference.expiresAtMs,order=elementClock.entityOrderIndex??scenario.actors.length;
        if(!Number.isSafeInteger(order)||order<0)throw new Error('印记消费容器缺少目标更新次序');
        const path=[Math.floor(timeMs/elementClock.stepMs),4,order,commands.length];
        commands.push({...command,id:`${command.id}:expire`,operation:'remove',timeMs,sourceSequencePath:path,
          sourceIdentity:{...command.sourceIdentity,sourceSequencePath:path}});
      }
    }
    // Refuse unsupported leaves before emitting a partial consumption.
    const extra=definition.extra[0];
    if (extra.kind==='freeze'&&event.controlSourceBound!==true) throw new Error('CN ice consumption requires control eligibility runtime');
    damagePacket(event,'consumed',event.timeMs,event.count,4000,event.damage,event.commonDamageOrdinal??0);
    if(extra.kind==='freeze'||event.extraPropertiesSourceBound===true)continue;
    if (extra.damageMode==='real') damagePacket(event,'light-real',event.timeMs,event.count,3000,event.realDamage,1);
    else if (extra.kind==='dot') {
      // Current ast_198 is Coexist with combineNumber=1 on the victim.
      // Retire future updates of the old timer when the new one is admitted.
      const replacementPath=[...event.sourceSequencePath,1];
      for (let i=packets.length-1;i>=0;i--) {
        const p=packets[i];
        if (p.generatedMarkKind==='fire-dot' && p.targetId===scenario.enemy.id &&
            (p.timeMs>event.timeMs || (p.timeMs===event.timeMs &&
              compareSourceSequencePaths(p.sourceSequencePath,replacementPath)>=0))) {
          supersededDamageHits.push({hitKey:p.hitKey,actorId:p.actorId,actionId:p.actionId,targetId:p.targetId,
            timeMs:p.timeMs,sourceSequencePath:[...p.sourceSequencePath],sourceIdentity:{...p.sourceIdentity},reason:'source-fire-timer-replaced',
            replacement:{id:event.id,actorId:event.actorId,actionId:event.actionId,timeMs:event.timeMs,
              sourceSequencePath:[...replacementPath],sourceIdentity:{...event.sourceIdentity}}});
          packets.splice(i,1);
        }
      }
      if (event.timerUpdates) {
        const schedule=compileCnFireTimerUpdates(event.timerUpdates);
        schedule.ticks.forEach((timeMs,i)=>{
          if (timeMs<event.timeMs) throw new Error('CN timer tick precedes mark consumption');
          const current=event.countSourcePolicy==='source-latest-consume-record-reference'?event.timerCounts?.find(row=>row.timeMs===timeMs):null;
          if(event.countSourcePolicy==='source-latest-consume-record-reference'&&(!current||!Number.isSafeInteger(current.count)||current.count<0||current.count>5))
            throw new Error('火周期缺少本次源消费计数');
          if (timeMs<=scenario.time.durationMs) damagePacket(current?{...event,sourceSequencePath:current.sourceSequencePath}:event,
            'fire-dot',timeMs,current?.count??event.count,1000,event.dotDamage,i+1);
        });
      } else periodic(event,event.count,1000,1000,6100,event.dotDamage,'fire-dot');
    }
    else if (extra.kind==='direct-sp'){
      const sourceSequencePath=[...event.sourceSequencePath,1];
      if(pet){
        const object=petRuntime.objects.find(row=>row.source.assetPath==='Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_793.asset'&&row.source.localId==='0');
        const f=object?.data.fields;
        if(object?.source.type!=='ConfigTSpElementParams'||f.elementConfigId!==793||f.recoverType?.rawValue!==0||
            f.shareType?.rawValue!==0||f.petShareType?.rawValue!==0||f.mainPetShareType?.rawValue!==0||f.enhanceable!==false||
            f.formulaParams?.fields?.function_2!==107203||f.formulaParams.fields.formulaParamValues[8]!==3000)
          throw new Error('奇波风印记回能缺少同源执行引用');
        petSpRecoveries.push({id:`cn-mark:${event.id}:sp`,timeMs:event.timeMs,sourceSequencePath,
          sourceActorId:event.actorId,sourcePetInstanceId:pet.instance.id,nativePetCastId:pet.cast.id,
          receiverKind:'pet',receiverId:pet.instance.id,nativePetInstanceId:pet.instance.id,elementId:793,source:object.source,
          generated:extra.amount});
      }else packets.push({hitKey:`cn-mark:${event.id}:sp`,actionId:event.actionId,
        actorId:event.actorId,targetId:scenario.enemy.id,timeMs:event.timeMs,sourceIdentity:event.sourceIdentity,sourceSequencePath,
        energy:{mode:'direct',amount:extra.amount,enhanceable:false},
        generatedMarkEvent:true,generatedMarkKind:'consumed-sp',generatedMarkElement:event.element});
    }
    else {
      const targetKind=extra.target==='source'?'actor':'enemy';
      const targetId=targetKind==='actor'?event.actorId:scenario.enemy.id;
      const native=consumedBuffs[event.element];
      const groupKey=`${targetKind}|${targetId}|${native.id}`;
      const active=(buffInstances.get(groupKey) ?? []).filter(c=>c.timeMs+c.durationMs>event.timeMs);
      // 59e65e9: Cover removes the matching config. 59e6780: Coexist
      // counts by elementId and removes the first list entry at capacity.
      if (active.length>=native.capacity) {
        const previous=active.shift();
        commands.push({...previous,id:`cn-mark:${event.id}:evict:${previous.id}`,operation:'remove',
          sourceActionId:event.actionId,sourceActorId:event.actorId,timeMs:event.timeMs,
          sourceSequencePath:[...event.sourceSequencePath,1,0],
          sourceIdentity:{...previous.sourceIdentity,sourceSequencePath:[...event.sourceSequencePath,1,0]}});
      }
      const command={id:`cn-mark:${event.id}:extra`,effectId:`cn-mark:${event.element}:consumed:${event.id}`,
        effectName:`三测${event.element}印记消耗`,sourceActionId:event.actionId,sourceActorId:event.actorId,
        operation:'apply',targetKind,targetId,timeMs:event.timeMs,durationMs:extra.durationMs,
        stackMode:'replace',stackDelta:1,maxStacks:1,sourceStatus:'verified-tuning-mark-generated',
        generatedVerified:true,appliedToCalculators:true,confidence:'verified',trackingStatus:'applied',tags:['cn-common-mark'],
        sourceSequencePath:[...event.sourceSequencePath,1,1],
        sourceIdentity:{asset:`Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_${native.id}.asset`,localId:'0',
          sourceIdentity:`Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_${native.id}.asset|0`,
          triggerSourceIdentity:event.sourceIdentity,
          ...(event.element==='dark'?{nativeElementIds:[421,422,423,424,425,426,427,428,429,430]}:{}),
          sourceSequencePath:[...event.sourceSequencePath,1,1],sameFrameVisibility:'strict-source-sequence'},
        modifiers:(extra.properties ?? [extra.property]).map(property=>{
          const attributeId=properties[property] ?? elementPropertyIds[property];
          if (!Number.isSafeInteger(attributeId)||attributeId<=0) throw new TypeError(`unbound CN consumed property ${property}`);
          return {kind:'battle-property',attributeId,bucket:extra.operation==='dynamic-percent'?'dynamicPercent':'dynamicExtra',
            valueRaw:extra.rawBasisPoints,propertyTags:[]};
        })};
      commands.push(command);active.push(command);buffInstances.set(groupKey,active);
    }
  }
  for(const event of holdingExecutions){
    validate(event);
    if(event.element!=='light'||!Number.isSafeInteger(event.count)||event.count<0||event.count>5||
        !Number.isSafeInteger(event.skillId)||event.skillId<0||!event.causedByHitKey||!event.acquisitionId)
      throw new Error('原生光追加缺少当前层数、获取身份或触发来源');
    const source=elementSources.find(object=>object.source.assetPath==='Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_951.asset'&&object.source.localId==='0');
    const params=source?.data.fields.formulaParams?.fields;
    if(params?.function_2!==119||params.formulaParamValues[7]!==950||!Number.isSafeInteger(params.formulaParamValues[8])||params.formulaParamValues[8]<0)
      throw new Error('光追加缺少当前951倍率参数来源');
    damagePacket(event,'light-held',event.timeMs,event.count,params.formulaParamValues[8],event.damage,0);
  }
  for (const window of periodicWindows) {
    validate(window);
    if (window.element!=='light' || !Number.isInteger(window.count) || window.count<1 || window.count>5)
      throw new TypeError('CN holding periodic damage is only enabled for positive light marks');
    if(window.countsFromState===true) {
      if(window.additionalHitClock&&window.ticks!=null) throw new Error('CN light callbacks cannot mix manually admitted ticks');
      const schedule=window.additionalHitClock?compileCnLightAdditionalHits(window.additionalHitClock):null;
      if(schedule) lightAdditionalHitSchedules.push({windowId:window.id,...schedule});
      const ticks=schedule?schedule.ticks:window.ticks;
      if(!Array.isArray(ticks)||!Number.isInteger(window.endTimeMs)||window.endTimeMs<window.timeMs||window.endTimeMs>scenario.time.durationMs)
        throw new Error('CN dynamic light holding requires explicit native ticks and bounded window');
      if(window.endSourceSequencePath!=null&&(!Array.isArray(window.endSourceSequencePath)||!window.endSourceSequencePath.length||
          !window.endSourceSequencePath.every(n=>Number.isSafeInteger(n)&&n>=0)))
        throw new Error('CN light window end source position invalid');
      const states=lightStateTransitions.filter(t=>t.element==='light');
      for(const state of states) if(!Number.isInteger(state.timeMs)||state.timeMs<0||state.timeMs>scenario.time.durationMs||
          !Number.isInteger(state.count)||state.count<0||state.count>5||!Array.isArray(state.sourceSequencePath)||
          !state.sourceSequencePath.length||!state.sourceSequencePath.every(n=>Number.isSafeInteger(n)&&n>=0))
        throw new Error('CN dynamic light holding requires ordered stack states');
      states.sort((a,b)=>a.timeMs-b.timeMs||compareSourceSequencePaths(a.sourceSequencePath,b.sourceSequencePath));
      if(!states.some(t=>t.id===window.transitionId&&t.timeMs===window.timeMs&&t.count===window.count))
        throw new Error('CN dynamic light holding initial state mismatch');
      let last=null;
      for(const [i,tick] of ticks.entries()) {
        if(window.additionalHitClock&&tick.targetId!==scenario.enemy.id) throw new Error('CN light callback target differs from scenario enemy');
        if(!Number.isInteger(tick.timeMs)||tick.timeMs<window.timeMs||tick.timeMs>window.endTimeMs||
            !Array.isArray(tick.sourceSequencePath)||!tick.sourceSequencePath.length||!tick.sourceSequencePath.every(n=>Number.isSafeInteger(n)&&n>=0)||
            last&&(tick.timeMs<last.timeMs||tick.timeMs===last.timeMs&&compareSourceSequencePaths(tick.sourceSequencePath,last.sourceSequencePath)<=0))
          throw new Error('CN light holding ticks must follow native time and source order');
        last=tick;
        if(tick.timeMs===window.timeMs&&compareSourceSequencePaths(tick.sourceSequencePath,window.sourceSequencePath)<=0||
            tick.timeMs===window.endTimeMs&&window.endSourceSequencePath&&compareSourceSequencePaths(tick.sourceSequencePath,window.endSourceSequencePath)>=0)
          throw new Error('CN light tick outside source-bounded instance');
        const position=`${tick.timeMs}|${tick.sourceSequencePath.join('.')}`;
        if(lightTickPositions.has(position)||states.some(s=>s.timeMs===tick.timeMs&&compareSourceSequencePaths(s.sourceSequencePath,tick.sourceSequencePath)===0))
          throw new Error('CN light tick needs a unique source position distinct from stack changes');
        lightTickPositions.add(position);
        let count=0;
        for(const state of states) {
          if(state.timeMs<tick.timeMs||state.timeMs===tick.timeMs&&compareSourceSequencePaths(state.sourceSequencePath,tick.sourceSequencePath)<0) count=state.count;
        }
        if(count) damagePacket({...window,sourceSequencePath:tick.sourceSequencePath},'light-held',tick.timeMs,count,100,window.damage,i);
      }
      continue;
    }
    if(window.timingPolicy!=='fixed-interval-reference') throw new Error('CN light holding is AfterDamage-triggered; fixed periodic windows require explicit reference policy');
    periodic(window,window.count,100,5000,scenario.time.durationMs,window.damage,'light-held');
  }
  supersededDamageHits.sort((a,b)=>a.timeMs-b.timeMs||compareSourceSequencePaths(a.sourceSequencePath,b.sourceSequencePath));
  return {commands,packets,supersededDamageHits,lightAdditionalHitSchedules,petSpRecoveries};
}
