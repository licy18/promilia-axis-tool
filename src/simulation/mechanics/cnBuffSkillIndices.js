import {compareSourceSequencePaths} from '../../domain/actionSourceSequence';
import {evaluateCnNativeFormula} from './cnNativeFormula';
import {qFromFloat,qAdd} from './verifiedCombatFormulaRuntime';
import {CN_PUBLIC_BETA_BUILD,isCnLive35102511Build} from '../compiler/cnSourceSnapshot';
import {getCnActionLayerSourceNodes,isCnIndexedSourceObjects} from './cnLayerInjections';

export function countCnBoundElementLayersAt(windows, {actorId,elementId,timeMs,sourceSequencePath}) {
  return windows.filter(window=>window.actorId===actorId&&window.elementId===elementId&&
    (window.startMs<timeMs||window.startMs===timeMs&&compareSourceSequencePaths(window.startSourceSequencePath,sourceSequencePath)<0)&&
    (timeMs<window.endMs||timeMs===window.endMs&&window.reason==='dispel'&&
      compareSourceSequencePaths(sourceSequencePath,window.endSourceSequencePath.slice(0,-1))<=0))
    .reduce((sum,window)=>sum+window.layerCount,0);
}

// The current Block buff owns its skill-index children. Other children are
// reported separately; this is not a complete implementation of the buff.
export function compileCnBuffSkillIndices({scenario,applications=[],clears=[],objects=[],availability={},gradeByActor={},formulas=[],timers,persistentWindGains=false}) {
  const events=[],commands=[],packets=[],immunityWindows=[],commonMarkGains=[],elementWindows=[],journal=[],unhandled=[],dispelReceipts=[],active=new Map(),usedTimers=new Set();
  const automaticTimers=timers?.policy==='stationary-unscaled-reference';
  if(automaticTimers&&(!Number.isSafeInteger(timers.stepMs)||timers.stepMs<1||timers.stepMs>1000||timers.updatesByApplication!=null))
    throw new Error('CN automatic bond clock requires stepMs 1..1000 without manual updates');
  if(timers&&!automaticTimers&&(timers.policy!=='explicit-native-updates'||!timers.updatesByApplication||Array.isArray(timers.updatesByApplication)))
    throw new Error('CN bond timers require explicit native updates by application');
  const nodes=isCnIndexedSourceObjects(objects)
    ?getCnActionLayerSourceNodes(objects)
    :new Map(objects.map(o=>[`${o.source.assetPath}|${o.source.localId}`,o]));
  if(!isCnIndexedSourceObjects(objects)&&nodes.size!==objects.length) throw new Error('CN buff child source identity ambiguous');
  const queue=[...applications.map(a=>({...a,kind:'apply'})),...clears.filter(c=>c.admitted&&c.targets?.some(t=>t.data.fields.elementConfigId===101010129)).map(c=>({...c,kind:'clear'}))];
  const seen=new Set();
  for(const item of queue) {
    if(!item.id||seen.has(item.id)||!Number.isInteger(item.timeMs)||item.timeMs<0||item.timeMs>scenario.time.durationMs||
        !scenario.actions.some(a=>a.id===item.actionId&&a.actorId===item.actorId)||!Array.isArray(item.sourceSequencePath)||
        !item.sourceSequencePath.length||!item.sourceSequencePath.every(n=>Number.isSafeInteger(n)&&n>=0)) throw new Error('CN buff lifecycle requires ordered actor events');
    seen.add(item.id);
  }
  queue.sort((a,b)=>a.timeMs-b.timeMs||compareSourceSequencePaths(a.sourceSequencePath,b.sourceSequencePath));
  const close=(state,timeMs,path,reason)=>{
    elementWindows.push({applicationId:state.id,actionId:state.actionId,actorId:state.actorId,elementId:101010129,layerCount:1,
      startMs:state.timeMs,endMs:timeMs,startSourceSequencePath:state.sourceSequencePath,endSourceSequencePath:path,reason});
    if(state.immunity) immunityWindows.push({...state.immunity,endMs:timeMs,
      endSourceSequencePath:reason==='expiry'?null:path.slice(0,-1),reason});
    if(state.timer) {
      const live35102511AutoTimer=automaticTimers&&isCnLive35102511Build(scenario.build);
      let updates;
      if(automaticTimers) {
        updates=[];
        let elapsed=0n,elapsedSeconds=0,previous=state.timeMs;
        const end=Math.min(timeMs,scenario.time.durationMs),instance=applications.findIndex(a=>a.id===state.id);
        // Explicit reference scenario: global millisecond grid, unscaled time,
        // parent created at the receipt, timer updates after action events.
        for(let t=(Math.floor(state.timeMs/timers.stepMs)+1)*timers.stepMs;t<=end;t+=timers.stepMs) {
          const dt=Math.fround((t-previous)/1000);
          if(live35102511AutoTimer){
            elapsedSeconds=Math.fround(elapsedSeconds+dt);
            elapsed=qFromFloat(elapsedSeconds);
          }else{
            elapsed=qAdd(elapsed,qFromFloat(dt));
          }
          previous=t;
          updates.push({timeMs:t,elapsedRawQ16:elapsed.toString(),sourceSequencePath:[scenario.actions.length,instance,updates.length]});
        }
        journal.push({id:state.id,operation:'timer-clock',policy:timers.policy,stepMs:timers.stepMs,
          updateCount:updates.length,ordering:'after-action-events',timeScale:1,freezePolicy:'unscaled-reference'});
      } else updates=timers.updatesByApplication[state.id];
      if(!Array.isArray(updates)) throw new Error('CN bond timer update stream missing');
      usedTimers.add(state.id);
      let count=0,lastTime=-1,lastElapsed=-1n;
      for(const [i,u] of updates.entries()) {
        if(!Number.isInteger(u.timeMs)||u.timeMs<state.timeMs||u.timeMs>scenario.time.durationMs||u.timeMs<=lastTime||
            typeof u.elapsedRawQ16!=='string'||!/^\d+$/.test(u.elapsedRawQ16)||!Array.isArray(u.sourceSequencePath)||
            !u.sourceSequencePath.length||!u.sourceSequencePath.every(n=>Number.isSafeInteger(n)&&n>=0)||
            u.timeMs===state.timeMs&&compareSourceSequencePaths(u.sourceSequencePath,state.sourceSequencePath)<=0)
          throw new Error('CN bond timer requires ordered native clocks and source positions');
        const elapsed=BigInt(u.elapsedRawQ16);
        if(elapsed<lastElapsed) throw new Error('CN bond timer elapsed clock cannot reset within one instance');
        lastTime=u.timeMs;lastElapsed=elapsed;
        // Expiry uses the existing parent boundary; an explicit dispel observes source order.
        // Live 35102511 aligns with AliveElementSystem (update before removal on natural expiry).
        if(u.timeMs>timeMs||u.timeMs===timeMs&&(reason==='expiry'?!live35102511AutoTimer:compareSourceSequencePaths(u.sourceSequencePath,path.slice(0,-1))>=0)) continue;
        if(elapsed<=BigInt(count)*65536n) continue;
        count++;
        const leaf=state.timer;
        packets.push({hitKey:`cn-bond-sp:${state.id}:${i}`,actorId:state.actorId,actionId:state.actionId,targetId:scenario.enemy.id,
          timeMs:u.timeMs,sourceSequencePath:[...u.sourceSequencePath,0],sourceIdentity:{asset:leaf.source.assetPath,localId:leaf.source.localId,
            parentApplicationId:state.id,timerElementId:101010216,timingPolicy:timers.policy},
          energy:{mode:'direct',amount:3,enhanceable:leaf.data.fields.enhanceable}});
        journal.push({id:state.id,operation:'timer-sp',timeMs:u.timeMs,count,amount:3,elapsedRawQ16:u.elapsedRawQ16});
      }
    }
    for(const [i,child] of state.children.entries()) if(timeMs<=scenario.time.durationMs) events.push({id:`${state.id}:${reason}:${i}`,build:scenario.build??'2160028',
      actorId:state.actorId,actionId:state.actionId,timeMs,sourceSequencePath:[...path,i],operation:'remove-source',element:child});
    for(const [i,command] of state.properties.entries()) if(timeMs<=scenario.time.durationMs)
      commands.push({...command,id:`${command.id}:${reason}`,operation:'remove',timeMs,sourceSequencePath:[...path,state.children.length+i],
        sourceIdentity:{...command.sourceIdentity,sourceSequencePath:[...path,state.children.length+i]}});
    journal.push({id:state.id,operation:timeMs<=scenario.time.durationMs?'end':'scheduled-expiry-outside-window',timeMs,reason});
  };
  for(const item of queue) {
    const old=active.get(item.actorId);
    if(old&&old.endMs<=item.timeMs) {close(old,old.endMs,[...old.sourceSequencePath,9],'expiry');active.delete(item.actorId);}
    if(item.kind==='clear') {
      const state=active.get(item.actorId);
      if(state) {close(state,item.timeMs,[...item.sourceSequencePath,9],'dispel');active.delete(item.actorId);}
      const sourceKey='Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_101010129.asset|0';
      const target=item.targets?.filter(target=>`${target.source.assetPath}|${target.source.localId}`===sourceKey&&
        target.source.type==='ConfigTBuffElementParams'&&target.data.fields.elementConfigId===101010129&&target.data.fields.combineType?.rawValue===5);
      if((item.targetEntityId??item.actorId)===item.actorId&&target?.length===1)
        for(const [index,ref]of (item.element?.data?.fields?.elementDataList??[]).entries())
          if(!ref.null&&`${ref.assetPath}|${ref.localId}`===sourceKey)dispelReceipts.push({eventId:item.id,index,sourceKey,
            actorId:item.actorId,timeMs:item.timeMs,removedApplicationId:state?.id??null});
      continue;
    }
    const f=item.element.data.fields,s=item.element.source;
    if(s.type!=='ConfigTBuffElementParams'||s.assetPath!=='Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_101010129.asset'||s.localId!=='0'||
        f.elementConfigId!==101010129||f.combineType?.rawValue!==5||f.time!==10000||f.pauseWhenExecutorLeave!==false||
        f.formulaParams?.fields?.function_1!==1||f.formulaParams.fields.formulaParamValues[6]!==10000)
      throw new Error('CN buff child indices require current block-buff source');
    if(active.has(item.actorId)) {journal.push({id:item.id,operation:'blocked',timeMs:item.timeMs});continue;}
    const children=[],properties=[];
    let timer,immunity;
    for(const [i,ref] of f.injectElementDataList.entries()) {
      const child=nodes.get(`${ref.assetPath}|${ref.localId}`);
      if(!child) throw new Error('CN buff child source missing');
      const cf=child.data.fields;
      if(cf.elementConfigId===101010208) {
        const target=cf.elementDataList?.[0];
        if(child.source.type!=='ConfigTImmuneElementParams'||child.source.assetPath!=='Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_101010208.asset'||
            child.source.localId!=='0'||cf.elementImmuneType?.rawValue!==1||cf.immuneType?.rawValue!==0||cf.immuneLayerType?.rawValue!==1||
            cf.immuneCampType?.rawValue!==0||cf.destroySelf!==-1||cf.combineType?.rawValue!==3||cf.executeTargetType?.rawValue!==0||
            cf.tags?.length||cf.immuneCustomInt?.length||cf.immuneElementTypes?.length||cf.elementDataList?.length!==1||
            target.assetPath!=='Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_101010115.asset'||target.localId!=='0'||
            cf.formulaParams?.fields.function_1!==1||cf.formulaParams.fields.function_2!==5||
            cf.formulaParams.fields.formulaParamValues[0]!==-1||cf.formulaParams.fields.formulaParamValues[6]!==10000)
          throw new Error('CN bond counter immunity source not bound');
        immunity={parentId:item.id,actorId:item.actorId,startMs:item.timeMs,startSourceSequencePath:[...item.sourceSequencePath,0,i],
          targetAsset:target.assetPath,targetLocalId:target.localId,sourceAsset:child.source.assetPath,sourceLocalId:child.source.localId};
        continue;
      }
      if(cf.elementConfigId===101010216&&automaticTimers&&gradeByActor[item.actorId]==null)
        throw new Error('CN automatic bond timer requires explicit actor grade');
      if(cf.elementConfigId===101010216&&timers&&gradeByActor[item.actorId]!=null) {
        const leaf=nodes.get('Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_101010217.asset|0'),lf=leaf?.data?.fields;
        const effect=cf.triggerEffectList?.[0]?.fields;
        if(child.source.type!=='ConfigTTriggerElementParams'||child.source.assetPath!=='Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_101010216.asset'||child.source.localId!=='0'||
            cf.triggerType?.rawValue!==0||cf.triggerParam1!==1||cf.triggerParam2!==1000||
            cf.timeExeFirstFrame!==true||cf.duration!==-1||cf.triggerFrequency!==0||cf.triggerInv!==0||cf.triggerCounter!==0||cf.maxCount!==0||
            cf.triggerIntervalTimes!==1||cf.deleteChildElement!==true||cf.combineType?.rawValue!==3||cf.triggerConditionList?.length||
            cf.zeroTriggerConditionList?.length||cf.finishTriggerConditionList?.length||cf.zeroTriggerEffectList?.length||cf.finishTriggerEffectList?.length||
            cf.triggerEffectList?.length!==1||effect?.effectType?.rawValue!==0||effect.targetType?.rawValue!==0||
            effect.targetElementUID?.assetPath!=='Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_101010217.asset'||effect.targetElementUID?.localId!=='0'||
            cf.formulaParams?.fields.function_1!==120001||cf.formulaParams.fields.formulaParamValues[11]!==4||cf.formulaParams.fields.formulaParamValues[6]!==10000||
            leaf?.source.type!=='ConfigTSpElementParams'||lf.elementConfigId!==101010217||lf.recoverType?.rawValue!==0||
            lf.enhanceable!==(scenario.build===CN_PUBLIC_BETA_BUILD||isCnLive35102511Build(scenario.build))||lf.stopSharing!==true||lf.executeTargetType?.rawValue!==0||lf.shareType?.rawValue!==0||
            lf.petShareType?.rawValue!==0||lf.mainPetShareType?.rawValue!==0||lf.formulaParams?.fields.function_1!==1||lf.formulaParams.fields.function_2!==5||
            lf.formulaParams.fields.formulaParamValues[0]!==3||lf.formulaParams.fields.formulaParamValues[6]!==10000)
          throw new Error('CN bond timer source not bound');
        const grade=gradeByActor[item.actorId],condition=formulas.filter(f=>f.id===120001);
        if(!Number.isInteger(grade)||grade<0||grade>6||condition.length!==1) throw new Error('CN bond timer requires explicit grade and formula');
        const evaluation=evaluateCnNativeFormula({program:condition[0],parameters:cf.formulaParams.fields.formulaParamValues,resolveProperty:p=>{
          if(p.typeInt!==-19||p.targetType!==1||p.prefix!==1||p.isFilter) throw new Error('CN bond timer grade operand unsupported');
          return grade;
        }});
        if(![0,1].includes(evaluation.value)) throw new Error('CN bond timer grade result must be boolean');
        journal.push({id:item.id,operation:'child-condition',elementId:101010216,timeMs:item.timeMs,grade,evaluation});
        if(evaluation.value) timer=leaf;
        continue;
      }
      const mastery=cf.elementConfigId===101010225;
      const overdrive=cf.elementConfigId===101010224;
      const damageUp=[101010213,101010224].includes(cf.elementConfigId)&&gradeByActor[item.actorId]!=null;
      if(child.source.type==='ConfigTChangePropertyElementParams'&&(mastery||damageUp)) {
        if(cf.attributeID?.rawValue!==(mastery?229:21)||cf.calculateType?.rawValue!==(mastery?2:1)||cf.combineType?.rawValue!==3||cf.time!==-1||
            cf.changeType?.rawValue!==0||cf.executeTargetType?.rawValue!==0||cf.defaultConditions?.length||cf.changePeopertyConditionArrayDatas?.length||
            cf.formulaParams?.fields?.function_1!==(mastery?1:120001)||cf.formulaParams.fields.function_2!==(mastery?3:5)||
            cf.formulaParams.fields.formulaParamValues[0]!==(mastery?2500:overdrive?3000:2000)||cf.formulaParams.fields.formulaParamValues[6]!==10000||
            (overdrive?cf.defaultPropertyTags?.length!==1||cf.defaultPropertyTags[0]!==307:cf.defaultPropertyTags?.length))
          throw new Error('CN bond property child source not bound');
        if(damageUp) {
          const grade=gradeByActor[item.actorId],conditions=formulas.filter(f=>f.id===120001);
          if(!Number.isInteger(grade)||grade<0||grade>6||conditions.length!==1) throw new Error('CN bond grade condition requires source formula and explicit grade');
          const evaluation=evaluateCnNativeFormula({program:conditions[0],parameters:cf.formulaParams.fields.formulaParamValues,resolveProperty:p=>{
            if(p.typeInt!==-19||p.targetType!==1||p.prefix!==1||p.isFilter) throw new Error('CN bond grade operand not supported');
            return grade;
          }});
          if(![0,1].includes(evaluation.value)) throw new Error('CN bond grade condition must be boolean');
          journal.push({id:item.id,operation:'child-condition',elementId:cf.elementConfigId,timeMs:item.timeMs,grade,evaluation});
          if(!evaluation.value) continue;
        }
        const path=[...item.sourceSequencePath,0,i],id=`${item.id}:property:${i}`;
        const command={id,effectId:`cn-buff-property:${id}`,effectName:mastery?'结缘超限强度':overdrive?'结缘超限增伤':'结缘定弦增伤',operation:'apply',timeMs:item.timeMs,
          durationMs:scenario.time.durationMs-item.timeMs+1,sourceActionId:item.actionId,sourceActorId:item.actorId,targetKind:'actor',targetId:item.actorId,
          stackMode:'replace',stackDelta:1,maxStacks:1,sourceStatus:'verified-battle-effect-generated',generatedVerified:true,
          appliedToCalculators:true,confidence:'verified',trackingStatus:'applied',sourceSequencePath:path,
          sourceIdentity:{asset:child.source.assetPath,localId:child.source.localId,parentAsset:s.assetPath,parentLocalId:s.localId,
            sourceSequencePath:path,sameFrameVisibility:'strict-source-sequence'},
          modifiers:[{kind:'battle-property',attributeId:mastery?229:21,bucket:mastery?'dynamicPercent':'dynamicExtra',valueRaw:mastery?2500:overdrive?3000:2000,propertyTags:overdrive?[307]:[],scaleWithStacks:false}]};
        properties.push(command);commands.push(command);continue;
      }
      if(child.source.type!=='ConfigTSwitchSkillIndexElementParams') {
        unhandled.push({parentId:item.id,sourceKey:`${ref.assetPath}|${ref.localId}`,type:child.source.type});continue;
      }
      if(cf.formulaParams?.fields?.function_1!==1||cf.formulaParams.fields.formulaParamValues[6]!==10000||typeof availability[item.actorId]?.[cf.skillID]!=='boolean')
        throw new Error('CN buff skill-index child requires source admission and skill availability');
      children.push(child);
      events.push({id:`${item.id}:child:${i}`,build:scenario.build??'2160028',actorId:item.actorId,actionId:item.actionId,timeMs:item.timeMs,
        sourceSequencePath:[...item.sourceSequencePath,0,i],operation:'apply',admitted:true,skillAvailable:availability[item.actorId][cf.skillID],element:child});
    }
    for(const [i,ref] of (f.notDelElementDataList??[]).entries()) {
      if(!persistentWindGains) {unhandled.push({parentId:item.id,sourceKey:`${ref.assetPath}|${ref.localId}`,type:'persistent-child-injection'});continue;}
      const leaf=nodes.get(`${ref.assetPath}|${ref.localId}`),lf=leaf?.data?.fields;
      if(ref.null!==false||ref.assetPath!=='Assets/ResourcesAssets/Config/Battle/Element/Assets/ast_750.asset'||ref.localId!=='0'||
          leaf?.source.type!=='ConfigTStackElementParams'||lf.elementConfigId!==750||lf.combineType?.rawValue!==4||lf.combineNumber!==5||
          lf.baseIntParams?.[0]!==1||lf.baseIntParams?.[1]!==5||lf.formulaParams?.fields.function_1!==1||lf.formulaParams.fields.formulaParamValues[6]!==10000)
        throw new Error('CN bond persistent wind source missing or unsupported');
      // ExecuteInjectElements iterates notDelElementData after owned children;
      // repeated references are separate injections and do not belong to parent cleanup.
      commonMarkGains.push({id:`${item.id}:persistent-mark:${i}`,element:'wind',amount:1,actorId:item.actorId,actionId:item.actionId,
        timeMs:item.timeMs,sourceSequencePath:[...item.sourceSequencePath,1,i],sourceIdentity:leaf.source,parentApplicationId:item.id});
    }
    active.set(item.actorId,{...item,children,properties,timer,immunity,endMs:item.timeMs+f.time});
    journal.push({id:item.id,operation:'apply-partial',timeMs:item.timeMs,endMs:item.timeMs+f.time});
  }
  for(const state of active.values()) close(state,state.endMs,[...state.sourceSequencePath,9],'expiry');
  for(const id of Object.keys(timers?.updatesByApplication??{})) if(!usedTimers.has(id)) throw new Error('CN bond timer stream has no active source instance');
  return {events,commands,packets,immunityWindows,commonMarkGains,elementWindows,journal,unhandled,dispelReceipts};
}
