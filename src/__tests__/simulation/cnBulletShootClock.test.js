import {it,expect} from 'vitest';
import source from '../../../fixtures/client-intake/cn-misa-aeniss-shooters-2160028.json';
import lan from '../../data/generated/cn-character-sources/cnCharacterSource_101014.json';
import ringSource from '../../../fixtures/client-intake/cn-maple-ring-shooter-2451868.json';
import {createCnBulletShootAgent,isCnBulletShootSourceSupported} from '../../simulation/mechanics/cnBulletShootClock';
import {compileCnBulletShootRequests} from '../../simulation/compiler/compileCnBulletShootRequests';
import {compileCnBulletBirthInputs} from '../../simulation/compiler/compileCnBulletBirthInputs';
import {compileCnV2ProgramRuns} from '../../simulation/mechanics/cnActionProgramLifecycle';

const config=(hero,control,delay)=>source.records.filter(r=>r.heroId===hero&&r.controlId===control)
  .flatMap(r=>r.instruction.fields.bulletShootDataConfigs.map(s=>s.fields)).find(s=>s.bullets[0].fields.delayTime===delay);
const tick=globalTimeSeconds=>({globalTimeSeconds,globalScale:1,ignoreGlobalTimeScale:false,canShoot:true,
  skillOwnerValid:true,fixedDeltaSeconds:1/60,maxFixedUpdateFrame:1});
const scenario={time:{fps:60,durationMs:1400},actors:[{id:'a'}]};
const binding={policy:'native-shooter-global-grid-reference',stepMs:20,phaseOrder:'next-world-update-after-creation',
  globalTimePolicy:'float32-world-seconds-reference',ownerPolicy:'valid-alive-reference',campEntityGlobalScale:1,
  ignoreGlobalTimeScale:false,maxFixedUpdateFrame:1};
const request=shooter=>({id:'shot',actorId:'a',actionId:'A',skillId:10700201,requestTimeMs:140,
  sourceKey:'native-emitter',sourceSequencePath:[7,2,0],shooter,bulletId:shooter.bullets[0].fields.bulletId});

it('emits the actual Coffin circular child once and keeps its unbound geometry explicit',()=>{
  const bullet=lan.summonSource.bulletGraph.bullets.find(bullet=>bullet.bulletId===480141006);
  const shooter=bullet.branches.flatMap(branch=>branch.actions).find(action=>action.actionType===3).summon.bulletShootDataConfigs[0].fields;
  expect(shooter.shotLayoutType.rawValue).toBe(3);
  const firing=compileCnBulletShootRequests({scenario,requests:[request(shooter)],binding});
  expect(firing.spawns).toHaveLength(1);expect(firing.spawns[0]).toMatchObject({bulletId:480141009,requestTimeMs:140});
  expect(firing.shooters[0].complete).toBe(true);
  const scene={...scenario,rulesetId:'cn-pc-0.3.0.6',build:'2160028',enemy:{id:'e'}};
  const template={bulletId:480141009,contactPolicy:'stationary-assumed-contact-reference',entityTypeMask:1,
    conditionState:'source-bullet-instance',conditions:{},logicIntervalSeconds:.02,recoveryIdsBySource:{}};
  const policy={policy:'preloaded-stationary-reference',stepMs:20,catalog:{build:'2160028'},templates:[template]};
  const result=compileCnBulletBirthInputs({scenario:scene,spawns:firing.spawns,binding:policy});
  expect(result.births).toHaveLength(1);expect(result.births[0].pose).toBeUndefined();
  expect(result.births[0].scenarioPolicy.poseBasis).toBe('unbound-condition-reference');
  expect(()=>compileCnBulletBirthInputs({scenario:scene,spawns:firing.spawns,binding:{...policy,templates:[{
    bulletId:480141009,pose:{},motion:{},contactGeometry:{},logicIntervalSeconds:.02,recoveryIdsBySource:{}}]}})).toThrow('bound native firing');
});

it('uses the native first-update sentinel and float32 fixed-step thresholds for all actual Aeniss delays',()=>{
  const expected=new Map([[0,0],[50,3],[75,5],[100,6],[150,9],[225,14],[300,18],[375,23],[450,27]]);
  const configs=source.records.filter(r=>r.heroId===112002).flatMap(r=>r.instruction.fields.bulletShootDataConfigs.map(s=>s.fields));
  for(const shooter of configs) {
    const agent=createCnBulletShootAgent(shooter),delay=shooter.bullets[0].fields.delayTime;
    const initial=agent.init();
    if(delay===0){expect(initial).toMatchObject([{fixedUpdates:0,delayTimeMs:0}]);continue;}
    expect(initial).toEqual([]);
    const seeded=agent.advance(tick(1));expect(seeded.deltaSeconds).toBe(0);expect(seeded.steps).toBe(0);
    const next=agent.advance(tick(2));expect(next.steps).toBe(58); // native defers ONE step, not a clamp to 1
    expect(next.emitted).toHaveLength(1);expect(next.emitted[0].fixedUpdates).toBe(expected.get(delay));
    expect(next.emitted[0].currentTimeSeconds).toBeGreaterThanOrEqual(Math.fround(delay/1000));
    expect(next.emitted[0].updateStepIndex).toBe(expected.get(delay)-1);
    expect(agent.advance(tick(3)).emitted).toEqual([]);
  }
});

it('iterates the actual two born entries once, retaining native slot deduplication instead of count multiplication',()=>{
  const shooter=config(107002,10700202,0),agent=createCnBulletShootAgent(shooter);
  expect(shooter.bulletCount).toBe(2);
  expect(agent.init()).toMatchObject([{bornIndex:0,shootSlotId:0,delayTimeMs:0}]);
  agent.advance(tick(1));
  expect(agent.advance(tick(2)).emitted).toMatchObject([{bornIndex:1,shootSlotId:1,delayTimeMs:50}]);
  expect(agent.snapshot()).toMatchObject({complete:true,shotSlots:[0,1]});
  const duplicate=structuredClone(shooter);duplicate.bullets[1].fields.shootSlotId=0;
  const repeated=createCnBulletShootAgent(duplicate);expect(repeated.init()).toHaveLength(1);
  repeated.advance(tick(1));expect(repeated.advance(tick(2)).emitted).toEqual([]);
  expect(repeated.snapshot().shotSlots).toEqual([0]);
  expect(isCnBulletShootSourceSupported({...shooter,bulletCount:4})).toBe(false);
  expect(isCnBulletShootSourceSupported({...shooter,buildLink:true})).toBe(false);
});

it('uses the supplied camp/entity scale, excludes skipped owner updates, and honors ignore-global state',()=>{
  const agent=createCnBulletShootAgent(config(107002,10700201,50));agent.init();
  expect(agent.advance({...tick(1),canShoot:false}).ownerUpdateSkipped).toBe(true);
  expect(agent.snapshot().timerSeconds).toBe(0);
  agent.advance(tick(2));
  const paused=agent.advance({...tick(3),globalScale:0});expect(paused.steps).toBe(0);expect(paused.emitted).toEqual([]);
  expect(agent.advance({...tick(4),skillOwnerValid:false}).ownerUpdateSkipped).toBe(true);
  expect(agent.advance({...tick(5),globalScale:0,ignoreGlobalTimeScale:true}).emitted).toHaveLength(1);
});

it('fires pending source shots after their creating action is interrupted and keeps batch identities unique',()=>{
  const record=source.records.find(r=>r.controlId===10700201&&r.instruction.fields.bulletShootDataConfigs[0].fields.bullets[0].fields.delayTime===50);
  const instruction=structuredClone(record.instruction);instruction.startFrame=0;instruction.endFrame=1;
  const run={program:{controlId:record.controlId,formIndex:0,instructions:[instruction]},selectedOrdinals:[instruction.ordinal],
    actorId:'a',actionId:'A',skillId:10700201,interruptAtEnd:true,
    scenePolicy:'stationary-single-target-assumed-hit',frames:[{frameIndex:0,timeMs:140,battleTimeSeconds:.14,
      fixedDeltaSeconds:1/60,sourceSequencePath:[7],executionAllowed:true}]};
  const program=compileCnV2ProgramRuns([run]);expect(program.spawns).toHaveLength(1);
  const firing=compileCnBulletShootRequests({scenario,requests:program.spawns,binding});
  expect(firing.spawns).toHaveLength(1);expect(firing.spawns[0].requestTimeMs).toBe(220);
  expect(firing.spawns[0].shooterEmission).toMatchObject({createdTimeMs:140,phase:'fixed-update',fixedUpdates:3,hostPhaseObserved:false});
  const batch=compileCnBulletShootRequests({scenario,requests:[request(config(107002,10700202,0))],binding});
  expect(batch.spawns.map(s=>s.requestTimeMs)).toEqual([140,220]);
  expect(batch.spawns.map(s=>s.id)).toEqual(['shot:born:0','shot:born:1']);
  // A shared pose cannot represent the native angular offsets of a volley.
  // The admitted production scene explicitly assumes contact without geometry.
  const scene={...scenario,rulesetId:'cn-pc-0.3.0.6',build:'2160028',enemy:{id:'e'}};
  expect(()=>compileCnBulletBirthInputs({scenario:scene,spawns:batch.spawns,binding:{
    policy:'preloaded-stationary-reference',stepMs:20,catalog:{build:'2160028'},
    templates:[{bulletId:107002008,pose:{},motion:{},contactGeometry:{},logicIntervalSeconds:.02,recoveryIdsBySource:{}}],
  }})).toThrow('bound native firing');
  expect(()=>compileCnBulletShootRequests({scenario,requests:program.spawns})).toThrow('explicit native shooter clock');
  expect(()=>compileCnBulletShootRequests({scenario,requests:program.spawns,binding:{...binding,ownerPolicy:'guess'}})).toThrow('explicit global grid');
});

it('executes the current Maple Ring as five native float32 rounds using the real child rather than the zero born placeholder',()=>{
 const source=ringSource.shooter.fields,agent=createCnBulletShootAgent(source,{ringReference:{
  policy:'seeded-per-emitter-local-ring-reference',seed:12345,worldPoseObserved:false,randomStateObserved:false}});
 expect(source.bullets[0].fields.bulletId).toBe(0);expect(source.ringShootDataConfig.fields.bulletId).toBe(199008013);
 const shots=[...agent.init()];agent.advance(tick(1));shots.push(...agent.advance(tick(4)).emitted);
 expect(shots).toHaveLength(5);expect(shots.map(s=>s.bulletId)).toEqual(Array(5).fill(199008013));
 expect(shots.map(s=>s.fixedUpdates)).toEqual([0,36,73,110,147]);
 expect(shots.map(s=>s.ring.roundIndex)).toEqual([0,1,2,3,4]);
 expect(shots.map(s=>s.bornIndex)).toEqual([0,1,2,3,4]);
 expect(agent.snapshot()).toMatchObject({complete:true,ring:{roundCount:5,totalRounds:5,actualBornCount:5,
  worldPoseObserved:false,randomStateObserved:false}});
});

const ringReference={policy:'seeded-per-emitter-local-ring-reference',seed:12345,worldPoseObserved:false,randomStateObserved:false};
it('advances a Ring round after 30 failed candidates and releases old spacing points by the source lifetime',()=>{
 const source=structuredClone(ringSource.shooter.fields),r=source.ringShootDataConfig.fields;
 Object.assign(r,{shotMode:{rawValue:1},shotRoundCount:3,shotOnceBulletCount:2,outerRadius:1,innerRadius:0,pointMinDistance:100});
 const agent=createCnBulletShootAgent(source,{ringReference});expect(agent.init()).toHaveLength(1);
 expect(agent.snapshot().ring).toMatchObject({roundCount:1,actualBornCount:1,randomDraws:62});
 agent.advance(tick(1));const later=agent.advance(tick(3)).emitted;
 expect(later).toHaveLength(1);expect(later[0].ring.roundIndex).toBe(2);
 expect(agent.snapshot().ring).toMatchObject({roundCount:3,totalRounds:3,actualBornCount:2});
});
it('retains the source last-unused angular sector and OnInit burst even when the configured round total is zero',()=>{
 const source=structuredClone(ringSource.shooter.fields),r=source.ringShootDataConfig.fields;
 Object.assign(r,{shotMode:{rawValue:1},shotRoundCount:0,shotOnceBulletCount:3,startAngle:-180,endAngle:180,pointMinDistance:.001});
 const agent=createCnBulletShootAgent(source,{ringReference}),shots=agent.init();
 expect(shots.map(s=>s.ring.angleIndex)).toEqual([2,1,0]);expect(agent.snapshot()).toMatchObject({complete:true,ring:{roundCount:1,totalRounds:0,actualBornCount:3}});
 expect(()=>createCnBulletShootAgent(source)).toThrow('explicit local-frame');
 expect(()=>createCnBulletShootAgent(source,{ringReference:{...ringReference,randomStateObserved:true}})).toThrow('explicit local-frame');
});
it('keeps every real Ring birth unique in the existing batch clock and refuses to treat its local points as world poses',()=>{
 const scene={rulesetId:'cn-pc-0.3.0.6',build:'2160028',time:{durationMs:5000,fps:60},actors:[{id:'hero',characterId:199008}],enemy:{id:'boss'}};
 const clock={...binding,ringReference},req={id:'ring',actorId:'hero',actionId:'exit',skillId:19900822,requestTimeMs:140,
  sourceSequencePath:[7,5,0],shooter:ringSource.shooter.fields};
 const firing=compileCnBulletShootRequests({scenario:scene,requests:[req],binding:clock});
 expect(firing.spawns.map(s=>s.id)).toEqual(Array.from({length:5},(_,i)=>`ring:ring-born:${i}`));
 const policy={policy:'preloaded-stationary-reference',stepMs:20,shooterClock:clock,catalog:{build:'2160028'},
  templates:[{bulletId:199008013,contactPolicy:'source-condition-reference',conditions:{},logicIntervalSeconds:.02,recoveryIdsBySource:{}}]};
 const births=compileCnBulletBirthInputs({scenario:scene,spawns:firing.spawns,binding:policy});
 expect(births.births).toHaveLength(5);expect(births.births.every(b=>b.pose===undefined&&b.scenarioPolicy.poseBasis==='unbound-condition-reference')).toBe(true);
 expect(()=>compileCnBulletBirthInputs({scenario:scene,spawns:firing.spawns,binding:{...policy,templates:[{
  bulletId:199008013,pose:{},motion:{},contactGeometry:{},logicIntervalSeconds:.02,recoveryIdsBySource:{}}]}})).toThrow('without world geometry');
 expect(()=>compileCnBulletShootRequests({scenario:scene,requests:[req]})).toThrow('explicit native shooter clock');
});
