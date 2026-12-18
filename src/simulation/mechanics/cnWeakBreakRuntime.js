import {qFromFloat,qFromInt,qDiv,qMul,qAdd,qToNumber} from './verifiedCombatFormulaRuntime';
import {compareSourceSequencePaths} from '../../domain/actionSourceSequence';
import {CN_PUBLIC_BETA_BUILD,isCnLive35102511Build} from '../compiler/cnSourceSnapshot';

// Current WeakBreakSystem/AliveProperty on the declared local, grounded target.
// The resource value is synchronized with the original three-value accumulator;
// this holder supplies native clock recovery and state-transition receipts.
export function createCnWeakBreakRuntime({scenario,binding,onEnter,clock}){
  if(!binding)return null;
  if(binding.policy!=='source-template-weak-break-reference'||binding.sourceSnapshotId!==scenario.sourceSnapshot?.id||
      binding.parameterSourceSnapshotId!=null&&binding.parameterSourceSnapshotId!==binding.sourceSnapshotId||
      binding.stepMs!==20||binding.localControl!==true||binding.grounded!==true||binding.rage!==false||
      typeof binding.isCanBreak!=='boolean'||!Number.isFinite(scenario.enemy.stats?.maxToughness)||scenario.enemy.stats.maxToughness<=0)
    throw new Error('击破运行需要当前来源、明确本地主控／地面参考和韧性基线');
  const definitions=new Map(binding.properties.map(row=>[row.id,row]));
  const raw=id=>{const row=definitions.get(id);if(!row||!Number.isFinite(row.rawValue))throw new Error(`击破属性${id}缺少参考来源`);return qFromFloat(row.rawValue);};
  const ratio=id=>{const row=definitions.get(id);return qDiv(raw(id),qFromInt(row.isCalRatio===1?10000:row.isCalRatio===2?1000:1));};
  const f=Math.fround,maximum=scenario.enemy.stats.maxToughness,stepMs=binding.stepMs;
  const breakSeconds=f(qToNumber(ratio(219))),endSeconds=f(qToNumber(ratio(220))),delay=ratio(217),rate=ratio(218);
  if(!(breakSeconds>0)||endSeconds<0||delay<0n||rate<0n)throw new Error('击破恢复与结束期需要正的原生参考参数');
  const quantize=value=>qToNumber(qFromFloat(f(value)));
  let state='none',point=scenario.enemy.stats.initialToughness,nextTick=stepMs,lastTime=0,lastDamage=0n,elapsed=0,endElapsed=0;
  const transitions=[],gaugeUpdates=[],elementTransitions=[];
  const jointTarget=binding.jointStrikeTarget;
  if(jointTarget&&(jointTarget.sourceSnapshotId!==scenario.sourceSnapshot.id||
      !Number.isSafeInteger(jointTarget.pointWindowMs)||jointTarget.pointWindowMs<=0||
      !Number.isFinite(jointTarget.littleWeakMs)||jointTarget.littleWeakMs<=0||
      !Number.isSafeInteger(jointTarget.largeThreshold)||jointTarget.largeThreshold<=0||jointTarget.largeThreshold>=10000||
      !Array.isArray(jointTarget.points)||jointTarget.points.some(value=>!Number.isSafeInteger(value)||value<=jointTarget.largeThreshold||value>=10000)))
    throw new Error('合击窗口需要当前来源的目标阈值和计时');
  const threshold=value=>f(f(maximum)*f(value/10000));
  const largeThreshold=jointTarget?threshold(jointTarget.largeThreshold):0;
  const jointPoints=jointTarget?.points.map(threshold);
  const jointStrikeWindows=[];
  const usedJointPoints=new Set();
  let observedPoint=0,pointIndex=-1,remaining=0,activeWindow=null;
  let targetAlive=(scenario.enemy.stats.initialHp??scenario.enemy.stats.maxHp??1)>0;
  const closeJointStrikeWindow=(timeMs,reason)=>{
    if(!activeWindow)return;
    activeWindow.closedAtMs=timeMs;
    activeWindow.closeReason=reason;
    activeWindow=null;
  };
  // MonsterEntity updates WeakBreakSystem before WeaknessPointToBreakSystem.
  // The threshold system samples the settled gauge once on that reference tick.
  const observeJointStrike=(timeMs,delta)=>{
    const large=point<=largeThreshold;
    if(large)usedJointPoints.clear();
    if(!large){
      const tolerance=Math.max(f(0.000001*Math.max(Math.abs(point),Math.abs(observedPoint))),1.1210387714598537e-44);
      if(Math.abs(f(point-observedPoint))>=tolerance){
        const crossed=jointPoints.findLastIndex(value=>observedPoint>value&&point<=value);
        if(crossed>=0){
          pointIndex=jointPoints.length-1-crossed;
          remaining=f(jointTarget.pointWindowMs/1000);
        }
      }
      if(remaining>0)remaining=Math.max(0,f(remaining-delta));
    }
    observedPoint=point;
    const kind=targetAlive&&state==='none'&&point>0
      ?large?'break':remaining>0&&pointIndex>=0?'point':null
      :null;
    const index=kind==='point'?pointIndex:null;
    if(activeWindow?.kind===kind&&activeWindow.pointIndex===index)return;
    closeJointStrikeWindow(timeMs,kind?'replaced':!targetAlive?'defeated':state!=='none'?'weak-break':
      activeWindow?.kind==='point'?'timer-ended':'gauge-recovered');
    if(!kind)return;
    activeWindow={id:`joint-strike-window:${jointStrikeWindows.length}`,kind,pointIndex:index,
      openedAtMs:timeMs,closedAtMs:null,threshold:kind==='break'?largeThreshold:jointPoints[jointPoints.length-1-index]};
    jointStrikeWindows.push(activeWindow);
  };
  const pointElement=binding.weakPointElement;
  const pointOnStateChange=pointElement?.policy==='source-local-weak-performance-state-change-reference';
  if(pointElement&&((!pointOnStateChange&&pointElement.policy!=='source-local-weak-performance-next-update-reference')||
    pointElement.sourceSnapshotId!==scenario.sourceSnapshot.id||
    !Number.isSafeInteger(pointElement.elementId)||pointElement.elementId<=0||!Number.isInteger(pointElement.consumeSkillTagMask)||pointElement.consumeSkillTagMask<=0))
    throw new Error('破绽存在性需要当前原生元素与消耗标签');
  let performanceState='none',pointElementActive=false;
  const elementChange=(operation,timeMs,extra={})=>{
    if(!pointElement)return;
    pointElementActive=operation==='apply';
    elementTransitions.push({id:`weak-point:${elementTransitions.length}`,timeMs,elementId:pointElement.elementId,name:pointElement.name,
      operation,...extra,policy:pointElement.policy});
  };
  const transition=(to,timeMs,extra={})=>{const from=state;state=to;transitions.push({id:`weak-break:${transitions.length}`,timeMs,from,to,...extra});};
  const sync=pointValue=>{
    if(!Number.isFinite(pointValue)||pointValue<0||pointValue>maximum)throw new Error('击破时钟需要实际韧性快照');
    point=pointValue;
  };
  const advance=({timeMs,currentPoint})=>{
    if(!Number.isFinite(timeMs)||timeMs<lastTime)throw new Error('击破时钟不能回退');
    sync(currentPoint);const before=point,from=lastTime;
    for(;nextTick<=timeMs;nextTick+=stepMs){
      if(!binding.isCanBreak)continue;
      const delta=clock?.localDeltaAt?clock.localDeltaAt(nextTick):f(stepMs/1000),qDelta=qFromFloat(delta);
      if(!Number.isFinite(delta)||delta<0)throw new Error('击破时钟需要非负原生localDeltaTime');
      // Before the public-beta state machine, OnUpdateWeakPerformance ran
      // before state progression and changed Vitals on the following update.
      if(pointElement&&!pointOnStateChange&&performanceState!==state){
        performanceState=state;
        if(state==='breaking')elementChange('apply',nextTick);
        else if(pointElementActive)elementChange('remove',nextTick,{reason:'weak-performance-exit'});
      }
      lastDamage=qAdd(lastDamage,qDelta);
      if(state==='breaking'||state==='little-breaking'){
        const little=state==='little-breaking';
        elapsed=f(elapsed+delta);
        const t=Math.min(1,f(elapsed/(little?f(jointTarget.littleWeakMs/1000):breakSeconds)));
        if(!little){
          point=quantize(f(f(maximum)*t));
          gaugeUpdates.push({timeMs:nextTick,value:point,kind:'breaking-recovery',elapsedSeconds:elapsed});
        }
        if(t>=1){
          elapsed=0;endElapsed=0;transition(little?'little-ending':'ending',nextTick);
          if(!little&&pointOnStateChange&&pointElementActive)elementChange('remove',nextTick,{reason:'weak-performance-exit'});
        }
      }else if(state==='ending'||state==='little-ending'){
        if(endSeconds>0){endElapsed=f(endElapsed+delta);if(endElapsed>=endSeconds)transition('none',nextTick);}
      }else if(delay>0n&&lastDamage>delay){
        const previous=point;
        point=Math.min(maximum,qToNumber(qAdd(qFromFloat(point),qMul(qMul(rate,qDelta),qFromFloat(maximum)))));
        if(point!==previous)gaugeUpdates.push({timeMs:nextTick,value:point,kind:'idle-recovery'});
      }
      if(jointTarget)observeJointStrike(nextTick,delta);
    }
    lastTime=timeMs;
    return point===before?[]:[{metric:'enemyToughness',value:point,timeMs,fromTimeMs:from,
      source:'cn-native-weak-break-clock',kind:state==='none'?'weakness-recovery':'breaking-recovery'}];
  };
  const readElementCountAt=({elementId,timeMs,sourceSequencePath})=>{
    if(elementId!==pointElement?.elementId)return undefined;
    // Target's native existElements checker includes free elements until
    // BaseElement.OnReset in LateUpdate. Keep consumption single-use, but
    // retain raw existence through all source actions in that reference frame.
    // The update boundary follows the declared reference clock.
    let count=0;
    for(const row of elementTransitions){
      if(row.timeMs>timeMs)break;
      const path=row.sourceSequencePath??[Math.floor(row.timeMs/stepMs),0];
      if(row.timeMs===timeMs&&compareSourceSequencePaths(path,sourceSequencePath)>0)continue;
      if(row.operation==='apply')count=1;
      else count=row.timeMs===timeMs&&compareSourceSequencePaths(sourceSequencePath,
        [Math.floor(row.timeMs/stepMs),Number.MAX_SAFE_INTEGER])<0?1:0;
    }
    return count;
  };
  return {advance,
    elementCount:elementId=>pointElement?.elementId===elementId?(pointElementActive?1:0):undefined,
    readElementCountAt,
    consumePointElement(packet,skillTags){
      if(!pointElement||!pointElementActive)return null;
      if(!Array.isArray(skillTags)||skillTags.some(tag=>!Number.isInteger(tag)||tag<0||tag>30))throw new Error('破绽消耗需要实际伤害技能标签');
      if(!skillTags.some(tag=>pointElement.consumeSkillTagMask&(1<<tag)))return null;
      elementChange('consume',packet.timeMs,{causedByHitKey:packet.hitKey,actorId:packet.actorId,actionId:packet.actionId,
        sourceSequencePath:[...packet.sourceSequencePath,0],skillId:packet.sourceIdentity.skillId,
        beforeConsumeEventType:pointElement.beforeConsumeEventType,afterConsumeEventType:pointElement.afterConsumeEventType,
        childElementIds:[...pointElement.childElementIds]});
      return elementTransitions.at(-1);
    },
    inBreak:()=>scenario.build===CN_PUBLIC_BETA_BUILD||isCnLive35102511Build(scenario.build)?
      state==='breaking'||state==='ending':state!=='none',
    canLosePoint:()=>maximum>0&&state==='none',
    damageBonus:()=>qToNumber(ratio(221)),
    jointStrikeBreakThreshold:()=>jointTarget?largeThreshold:null,
    afterJointStrikeHit(packet){
      if(!jointTarget||!targetAlive||pointIndex<0||observedPoint<=largeThreshold||usedJointPoints.has(pointIndex)||
          state==='breaking'||state==='ending')return;
      usedJointPoints.add(pointIndex);
      closeJointStrikeWindow(packet.timeMs,'joint-strike-hit');
      remaining=0;
      elapsed=0;endElapsed=0;
      transition('little-breaking',packet.timeMs,{causedByHitKey:packet.hitKey,pointIndex});
    },
    noteDamage({timeMs,targetHp}={}){
      lastDamage=0n;
      if(jointTarget&&targetHp===0){
        targetAlive=false;
        closeJointStrikeWindow(timeMs,'defeated');
      }
    },
    afterWeakness({delta:applied,before,after},packet){
      sync(after.enemyToughness.currentValue);
      if(!binding.isCanBreak||state!=='none'||before.enemyToughness.currentValue<=0||point>0||applied.delta<=0)return;
      elapsed=0;endElapsed=0;
      const path=[...packet.sourceSequencePath,1],event={id:`${packet.hitKey}:enter-weak-break`,eventType:27,targetId:scenario.enemy.id,
        actorId:packet.actorId,actionId:packet.actionId,timeMs:packet.timeMs,sourceSequencePath:path,causedByHitKey:packet.hitKey,
        attackerEntityId:packet.sourceIdentity?.attackerEntityId??packet.sourceIdentity?.nativeEnemyInstanceId??
          packet.sourceIdentity?.nativePetInstanceId??packet.sourceIdentity?.summonedItemInstanceId??
          packet.sourceIdentity?.independentInstanceId??packet.actorId};
      // The source transmits the target event before SetWeakState; child
      // effects cannot retroactively modify this hit's already computed HP.
      onEnter?.(event);transition('breaking',packet.timeMs,{causedByHitKey:packet.hitKey,attackerEntityId:event.attackerEntityId});
      closeJointStrikeWindow(packet.timeMs,'weak-break');
      // Public-beta WeakBreakPerformance invokes InjectElement from the
      // synchronous state-change callback after the entry listeners.
      if(pointOnStateChange)elementChange('apply',packet.timeMs,{
        sourceSequencePath:[...path,Number.MAX_SAFE_INTEGER],causedByHitKey:packet.hitKey});
    },
    snapshot(){return {policy:binding.policy,reference:{...binding},state,currentPoint:point,maximumPoint:maximum,
      parameters:{breakSeconds,endSeconds,recoveryDelaySeconds:qToNumber(delay),recoveryRate:qToNumber(rate),breakDamageUp:qToNumber(ratio(221))},
      elapsedSeconds:elapsed,endElapsedSeconds:endElapsed,
      transitions:[...transitions],gaugeUpdates:[...gaugeUpdates],...(pointElement?{pointElementActive,elementTransitions:[...elementTransitions]}:{}),
      ...(jointTarget?{jointStrike:{target:jointTarget,windows:jointStrikeWindows.map(row=>({...row})),
        pointWindowRemainingMs:activeWindow?.kind==='point'?remaining*1000:0}}:{}),
      scope:pointOnStateChange?'local-grounded-state-change-reference':'local-grounded-next-grid-update-reference',hostOrderObserved:false};},
  };
}
