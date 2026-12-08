import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {setTimeout as sleep} from 'node:timers/promises';
import {chromium,expect} from '@playwright/test';
import {verifyPetLinkedSegments} from './verify-pet-linked-segments.mjs';
import {verifyPetSpatialStops} from './verify-pet-spatial-stops.mjs';
import {verifyPetBallistics} from './verify-pet-ballistics.mjs';
import {verifyPetNativeRange} from './verify-pet-native-range.mjs';
import {verifyPetOwnRestore} from './verify-pet-own-restore.mjs';
import {readPetObservationRemainder} from './pet-observation-remainder.mjs';

const directory=dirname(fileURLToPath(import.meta.url));
const root=resolve(directory,'../..');
const port=Number(process.argv[2]??5194);
const dist=resolve(directory,process.argv[3]??'dist-preview');
const verifyTeam=process.argv[5]==='team';
const verifySummons=process.argv[5]==='summons';
const verifyLoadouts=process.argv[5]==='loadouts';
const verifyLocalCooldown=process.argv[5]==='local-cooldown';
const verifyEnemyPresets=process.argv[5]==='enemy-presets';
const verifyDealBreak=process.argv[5]==='deal-break';
const verifyMarkWindow=process.argv[5]==='mark-window';
const verifyActionImmunity=process.argv[5]==='action-immunity';
const verifyOwnerSp=process.argv[5]==='owner-sp';
const verifyDamageBuffs=process.argv[5]==='damage-buffs';
const verifyRoleTimers=process.argv[5]==='role-timers';
const verifyPetTimeline=process.argv[5]==='pet-timeline';
const verifyPetBatch=process.argv[5]==='pet-batch';
const verifyPetForms=verifyPetBatch&&process.argv.includes('--pet-forms');
const verifyPetBallisticForm=verifyPetForms&&process.argv.includes('--pet-ballistic-form');
const verifyNativeRange=verifyPetBatch&&process.argv.includes('--pet-native-range');
const verifyOwnRestore=verifyPetBatch&&process.argv.includes('--pet-own-restore');
const verifyPetFormTimer=verifyPetForms&&process.argv.includes('--pet-form-timer');
const verifyPetTimedSignature=verifyPetBatch&&process.argv.includes('--pet-timed-signature');
const verifyPetFrozenControl=verifyPetBatch&&process.argv.includes('--pet-frozen-control');
const verifyPetSphereCollision=verifyPetBatch&&process.argv.includes('--pet-sphere-collision');
const verifyPetReturningContact=verifyPetBatch&&process.argv.includes('--pet-returning-contact');
const spatialProofMode=verifyPetBatch?process.argv.find(arg=>arg.startsWith('--pet-spatial-proof='))?.split('=')[1]:null;
assert(spatialProofMode==null||['rotation-reset','terrain-ray','travel-distance'].includes(spatialProofMode));
const verifyPetObservation=verifyPetTimedSignature||verifyPetFrozenControl||verifyPetSphereCollision||verifyPetReturningContact||!!spatialProofMode;
const timelineTimeout=verifyPetObservation?120000:30000;
const reportTimeout=verifyPetObservation?120000:60000;
const verifyPetLockPoint=verifyPetForms&&process.argv.includes('--pet-lock-point');
const verifyPetLinks=verifyPetBatch&&process.argv.includes('--pet-linked-segments');
const verifyPetStops=verifyPetBatch&&process.argv.includes('--pet-spatial-stops');
const verifyPetResource=verifyPetBatch&&process.argv.includes('--pet-resource');
const verifyPetDot=verifyPetBatch&&process.argv.includes('--pet-dot');
const verifyPetTargetTimer=verifyPetDot&&process.argv.includes('--pet-target-timer');
const verifyPetHealTimer=verifyPetBatch&&process.argv.includes('--pet-heal-timer');
const verifyPetShields=verifyPetBatch&&process.argv.includes('--pet-shields');
const verifyPetBanish=verifyPetBatch&&process.argv.includes('--pet-banish');
const verifyPetItem=verifyPetBatch&&process.argv.includes('--pet-summoned-item');
const verifyPetElemental=verifyPetBatch&&process.argv.includes('--pet-elemental');
const verifyPetOpening=verifyPetBatch&&process.argv.includes('--pet-opening-signature');
const verifyPetTargetAcquisition=verifyPetBatch&&process.argv.includes('--pet-target-acquisition');
const verifyPetAfterDamage=verifyPetBatch&&process.argv.includes('--pet-after-damage');
const verifyPetTargetBlock=verifyPetBatch&&process.argv.includes('--pet-target-block');
const verifyPetCampPending=verifyPetBatch&&process.argv.includes('--pet-camp-pending');
const verifyPetFriendlyContact=verifyPetBatch&&process.argv.includes('--pet-friendly-contact');
const verifyPetSweptAlly=verifyPetBatch&&process.argv.includes('--pet-swept-ally');
const verifyPetTerrain=verifyPetBatch&&process.argv.includes('--pet-terrain-deployment');
const verifyPetBulletPack=verifyPetBatch&&process.argv.includes('--pet-bullet-pack');
const verifyPetTargetHealth=verifyPetBatch&&process.argv.includes('--pet-target-health');
const verifyPetGroundedSector=verifyPetBatch&&process.argv.includes('--pet-grounded-sector');
const verifyPetTypeImmunity=verifyPetBatch&&process.argv.includes('--pet-type-immunity');
const verifyPetTriggeredCast=verifyPetBatch&&process.argv.includes('--pet-triggered-cast');
const verifyPetLateTrigger=verifyPetTriggeredCast&&process.argv.includes('--pet-late-trigger');
const verifyJointCast=process.argv[5]==='joint-strike'||verifyPetTimeline||verifyPetBatch;
const verifyJointWindows=process.argv[5]==='joint-windows'||verifyJointCast;
const verifyPetCatalogue=process.argv[5]==='pet-catalogue'||verifyPetBatch;
const selectedPetId=verifyPetCatalogue?Number(process.argv[6]??500573):500005;
const selectedPetSource=verifyPetBatch?JSON.parse(await readFile(resolve(root,
  `src/data/generated/cn-pet-sources/cn-pc-3217420-planning/pet-source-${selectedPetId}.json`),'utf8')):null;
const selectedJointControl=selectedPetSource?.slots[601]?.levels.find(row=>row.level===1)?.controlId;
const expectedJointCost=selectedPetSource?.sourceTables.skillsub_logic.find(row=>row.skillId===selectedJointControl)?.spCost??0;
const verifyPetOrdinary=process.argv[5]==='pet-ordinary'||verifyPetCatalogue||verifyPetTimeline;
const verifyPetCommand=process.argv[5]==='pet-command'||verifyPetOrdinary;
const petReceiptName=verifyPetTimeline?'pet-timeline':verifyPetBatch?`pet-batch-${selectedPetId}`:
  verifyPetCatalogue?`pet-catalogue-${selectedPetId}`:verifyPetOrdinary?'pet-ordinary':'pet-command';
const verifyLive=process.argv.includes('--live');
const previewFallbacks=process.argv.filter(value=>value.startsWith('--fallback-root=')).flatMap(value=>
  ['--fallback-root',resolve(directory,value.slice('--fallback-root='.length))]);
const results=resolve(directory,'browser-verification');
await mkdir(results,{recursive:true});
const origin=`http://127.0.0.1:${port}`;
const receiptTag=process.argv.find(value=>value.startsWith('--receipt-tag='))?.slice('--receipt-tag='.length);
if(receiptTag!=null)assert(/^[a-z0-9-]+$/.test(receiptTag),'invalid acceptance receipt tag');
const receiptPrefix=`${verifyLive?`live-${port}-`:''}${receiptTag?`${receiptTag}-`:''}`;
const server=verifyLive?null:spawn(process.execPath,['scripts/release-static-server.mjs','--root',dist,'--port',String(port),...previewFallbacks],
  {cwd:root,windowsHide:true,stdio:['ignore','ignore','pipe']});
let browser;
try {
  for(let attempt=0;;attempt++){
    if(server)assert.equal(server.exitCode,null,'candidate server exited');
    if(await fetch(origin).then(response=>response.ok).catch(()=>false))break;
    assert(attempt<30,'candidate server did not come up');
    await sleep(250);
  }
  browser=await chromium.launch({channel:'msedge',headless:true});
  const width=Number(process.argv[4]??1440);
  const page=await browser.newPage({viewport:{width,height:1080}});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  const traceWorker=process.argv.includes('--trace-worker');
  const networkErrors=[];
  const dragTrace=[];
  if(traceWorker){
    page.on('response',response=>{if(response.status()>=400)networkErrors.push({status:response.status(),path:new URL(response.url()).pathname});});
    page.on('requestfailed',request=>networkErrors.push({path:new URL(request.url()).pathname,error:request.failure()?.errorText}));
  }
  await page.addInitScript(trace=>{
    const OriginalWorker=window.Worker;
    const journal=trace?window.publicBetaWorkerTrace=[]:null;
    window.Worker=class extends OriginalWorker{
      constructor(...args){
        super(...args);
        this.addEventListener('message',({data})=>{
          journal?.push({event:'result',id:data.id,ok:data.ok,error:data.error,elapsed:data.performance?.totalMs,at:performance.now()});
          if(data.report?.kind==='cn-headless-result-report')window.publicBetaSmokeReport=data.report;
          if(data.ok===false)window.publicBetaSmokeError=data.error;
        });
        if(journal)this.addEventListener('error',event=>journal.push({event:'error',message:event.message,at:performance.now()}));
      }
      postMessage(message,...args){
        if(journal)journal.push({event:'post',id:message.id,mode:message.resultMode,at:performance.now(),
          options:message.options?{observationMs:message.options.observationMs,baseline:message.options.baseline,
            actions:message.options.actions,petDeployments:message.options.petDeployments}:null});
        return super.postMessage(message,...args);
      }
    };
  },traceWorker);
  const status=page.getByTestId('cn-timeline-status');
  const actions=page.locator('[data-testid="workbench-timeline-action"]:not([data-source-triggered-fragment="true"])');
  const readActions=()=>actions.evaluateAll(els=>els.map(el=>({id:el.dataset.actionId,startMs:Number(el.dataset.startMs)})));
  const ready=()=>expect(status).toHaveAttribute('data-status','ready',{timeout:timelineTimeout});
  let step='open';
  let inspectionPage=page;
  try {
    const response=await page.goto(origin+'/#/workbench');
    assert.equal(response?.status(),200);
    const entry=await page.locator('script[type="module"][src]').first().getAttribute('src');
    const panel=page.getByTestId('cn-boss-release');
    await expect(panel.locator('summary')).toContainText('公测 3217420',{timeout:30000});
    await ready();
    const clearAxis=async()=>{
      await panel.locator('summary').click();
      await page.getByTestId('cn-boss-example-empty').click();
      await panel.locator('summary').click();
    };
    await clearAxis();
    await expect(actions).toHaveCount(0);
    const jointStrikeTarget=page.getByTestId('cn-reference-joint-strike-target');
    const toughness=page.getByTestId('cn-reference-toughness');
    const report=page.getByTestId('cn-combat-report');
    const checkObservation=async result=>{
      const remainder=verifyPetObservation?readPetObservationRemainder(result):
        {pending:result.pendingDamageActions,ordinaryAtObservation:[]};
      assert.deepEqual(remainder.pending,[]);
      if(remainder.ordinaryAtObservation.length)
        await expect(report.getByTestId('cn-report-pending-damage')).toContainText('尚未发完弹体');
      return remainder.ordinaryAtObservation;
    };
    let jointToughness=1200;
    if(verifyJointWindows){
      step='configure the sourced joint-strike target';
      await jointStrikeTarget.selectOption('311004');
      await toughness.fill(String(jointToughness));
      await toughness.press('Tab');
      const energy=page.getByTestId('cn-reference-energy');
      await energy.fill('100');
      await energy.press('Tab');
      if(verifyJointCast){
        await page.getByTestId('cn-pet-select').selectOption(String(verifyPetBatch?selectedPetId:500005));
        const petSp=page.getByTestId('cn-pet-initial-sp');
        await petSp.fill(String(expectedJointCost));
        await petSp.press('Tab');
      }
      await page.getByTestId('workbench-timeline-duration-select').selectOption('30000');
    }
    await page.getByTestId('workbench-timeline-zoom-input').fill('0.5');
    const drag=async (skillId,timeMs,characterId=101010,entryType='workbench-skill-entry',previewCheck=null)=>{
      const source=page.locator(`[data-testid="${entryType}"][data-skill-id="${skillId}"]`).first();
      await source.scrollIntoViewIfNeeded();
      const rect=await source.boundingBox();
      assert(rect);
      const x=rect.x+rect.width/2,y=rect.y+rect.height/2;
      const sourceHit=traceWorker?await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.closest('[data-skill-id]')?.dataset.skillId,{x,y}):null;
      await page.mouse.move(x,y);
      await page.mouse.down();
      await page.mouse.move(x+8,y,{steps:2});
      const laneId=skillId===10101016?`kibo-actor-${characterId}`:`actor-${characterId}`;
      const lane=page.locator(`[data-testid="workbench-timeline-row"][data-lane-id="${laneId}"]`);
      await lane.scrollIntoViewIfNeeded();
      const viewport=page.getByTestId('workbench-timeline-viewport');
      const duration=Number(await page.getByTestId('workbench-timeline-grid-preview').getAttribute('data-duration-ms'));
      let row,target;
      await expect.poll(async()=>{
        row=await lane.boundingBox();
        const view=await viewport.boundingBox();
        target=row.x+row.width*timeMs/duration;
        const offset=target-view.x;
        if(offset>=0&&offset<view.width)return true;
        await viewport.evaluate((el,delta)=>{el.scrollLeft+=delta;},offset-view.width/2);
        return false;
      },{message:`drop ${skillId} at ${timeMs}ms must be within the visible timeline`}).toBe(true);
      await page.mouse.move(target,row.y+24,{steps:16});
      if(traceWorker)dragTrace.push({skillId,timeMs,sourceHit,landing:await page.evaluate(({x,y})=>{
        const actual=document.elementFromPoint(x,y),feedback=document.querySelector('[data-testid="cn-drag-feedback"]');
        return {x,y,lane:actual?.closest('[data-lane-id]')?.dataset.laneId,element:actual?.className,
          status:feedback?.dataset.status,message:feedback?.textContent?.trim()};
      },{x:target,y:row.y+24})});
      if(previewCheck){
        await previewCheck();
        await page.keyboard.press('Escape');
      }
      await page.mouse.up();
      await ready();
      return duration/row.width;
    };
    const readTime=async action=>Number(await action.getAttribute('data-start-ms'));
    const moveBlock=async(block,offsetMs)=>{
      await block.scrollIntoViewIfNeeded();
      const viewport=await page.getByTestId('workbench-timeline-viewport').boundingBox();
      const bounds=await block.boundingBox();
      const laneId=await block.getAttribute('data-lane-id');
      const lane=await page.locator(`[data-testid="workbench-timeline-row"][data-lane-id="${laneId}"]`).boundingBox();
      const duration=Number(await page.getByTestId('workbench-timeline-grid-preview').getAttribute('data-duration-ms'));
      const x=(Math.max(viewport.x,bounds.x)+Math.min(viewport.x+viewport.width,bounds.x+bounds.width))/2;
      const y=bounds.y+bounds.height/2;
      await page.mouse.move(x,y);
      await page.mouse.down();
      await page.mouse.move(x+offsetMs*lane.width/duration,y,{steps:12});
      await page.mouse.up();
      await ready();
    };
    const choose=characterId=>page.locator(`[data-testid="workbench-action-library-actor"][data-character-id="${characterId}"]`).click();
    const switchAt=async(characterId,timeMs)=>{
      await page.getByTestId('workbench-add-switch-action').click();
      const row=page.getByTestId('cn-team-switch-row').last();
      await row.getByRole('combobox').selectOption(String(characterId));
      const time=row.getByRole('spinbutton');
      await time.fill(String(timeMs));
      await time.press('Tab');
      await ready();
    };
    step='drag star-skill';
    await drag(10101012,1000);
    await expect(actions).toHaveCount(1);
    assert.equal((await readActions())[0].startMs,1000);
    if(verifyPetBatch)await expect(page.getByTestId('workbench-timeline-duration-select')).toHaveValue('30000');
    if(verifyPetOpening){
      await page.getByTestId('workbench-timeline-duration-select').selectOption('60000');
      await ready();
    }
    step='drag normal chain';
    await drag(10101001,7000);
    await expect.poll(()=>actions.count(),{timeout:timelineTimeout}).toBeGreaterThan(2);
    await expect(page.getByTestId('cn-append-queue')).toHaveCount(0);
    await ready();
    let jointAt=14000,pairedOccupancy;
    if(verifyPetBatch){
      step='find a joint-strike window for the selected Pet';
      const readSetupReport=async()=>{
        await page.getByTestId('cn-planning-calculate').click();
        await expect(report).toBeVisible({timeout:reportTimeout});
        const setup=await page.evaluate(()=>window.publicBetaSmokeReport);
        await report.getByRole('button',{name:/关闭.*报告/}).click();
        return setup;
      };
      const setup=await readSetupReport();
      if(!setup.targetWeakBreak.jointStrike.windows.some(row=>row.openedAtMs<=jointAt&&jointAt<(row.closedAtMs??Infinity))){
        // Derive the fixture from the uncapped toughness damage before the intended command.
        await toughness.fill('100000');
        await toughness.press('Tab');
        await ready();
        const uncapped=await readSetupReport();
        const damage=uncapped.deltas.filter(row=>row.trackKey==='enemyToughnessDamage'&&row.timeMs<jointAt)
          .reduce((sum,row)=>sum+row.delta,0);
        assert(damage>0,'opening actions must deal toughness damage');
        jointToughness=Math.ceil(damage*2);
        await toughness.fill(String(jointToughness));
        await toughness.press('Tab');
        await ready();
      }
    }
    if(verifyJointWindows)await drag(verifyJointCast?10101026:10101013,verifyJointCast?jointAt:15000);
    const heroJoint=page.locator('[data-testid="workbench-timeline-action"][data-lane-id="actor-101010"][data-skill-id="10101026"]');
    const petJoint=page.locator('[data-testid="workbench-timeline-action"][data-lane-id="kibo-actor-101010"][data-skill-id="10101026"]');
    if(verifyPetTimeline){
      step='drag the linked strike from the Pet lane';
      await expect(petJoint).toHaveAttribute('data-start-ms',String(jointAt));
      await expect(heroJoint).toHaveAttribute('data-start-ms',String(jointAt));
      await moveBlock(petJoint,400);
      const movedAt=await readTime(heroJoint);
      assert(movedAt>jointAt);
      jointAt=movedAt;
      await expect(petJoint).toHaveAttribute('data-start-ms',String(jointAt));
    }
    const arranged=await readActions();
    assert(arranged.length>2,'normal input did not expand into a chain');
    assert.equal(arranged[1].startMs,7000);
    step='save and restore';
    await page.getByTestId('workbench-save-draft').click();
    await page.reload();
    await ready();
    assert.deepEqual(await readActions(),arranged);
    if(verifyJointWindows){
      await expect(jointStrikeTarget).toHaveValue('311004');
      await expect(toughness).toHaveValue(String(jointToughness));
      assert.equal(arranged.at(-1).startMs,verifyJointCast?jointAt:15000);
      if(verifyJointCast)await expect(page.getByTestId('cn-pet-select')).toHaveValue(String(verifyPetBatch?selectedPetId:500005));
      if(verifyPetTimeline){
        await expect(petJoint).toHaveAttribute('data-start-ms',String(jointAt));
        pairedOccupancy={startMs:jointAt,heroDurationMs:Number(await heroJoint.getAttribute('data-duration-ms')),
          petDurationMs:Number(await petJoint.getAttribute('data-duration-ms'))};
        assert(pairedOccupancy.heroDurationMs>0&&pairedOccupancy.petDurationMs>0);
      }
    }
    step='calculate';
    await page.getByTestId('cn-planning-calculate').click();
    await expect(report).toBeVisible({timeout:reportTimeout});
    await expect(report.getByRole('heading',{name:'公测战斗报告'})).toBeVisible();
    if(verifyRoleTimers)await expect(page.getByText(/公测当前来源/)).toBeVisible();
    const settled=await page.evaluate(()=>window.publicBetaSmokeReport);
    assert.equal(settled.identity.dataBuild,'3217420');
    assert.equal(settled.identity.mechanicsBuild,'3217420');
    await checkObservation(settled);
    assert(settled.totals.enemyHpDamage>0);
    let targetAcquisition;
    if(verifyPetTargetAcquisition){
      const triggered=settled.effects.targetElements.filter(row=>row.kind==='target-after-element-trigger'&&row.elementId===600072);
      const immunity=settled.effects.targetElements.filter(row=>row.kind==='target-specific-immunity'&&row.elementId===600074);
      const ticks=settled.effects.targetTimeHits.filter(row=>row.elementId===600071);
      assert(triggered.length&&immunity.length&&ticks.some(row=>row.appliedHpDamage>0),'实际叠层须触发麻痹、清理与周期伤害');
      targetAcquisition={triggeredAtMs:triggered[0].timeMs,filterIds:immunity[0].filteredElementIds,
        ticks:ticks.map(row=>({timeMs:row.timeMs,damage:row.appliedHpDamage,weakness:row.enemyToughnessDamage}))};
    }
    let jointStrike,jointCast;
    if(verifyJointWindows){
      step='verify displayed target windows and the weakness break';
      const table=report.getByTestId('cn-report-joint-strike-windows');
      await expect(table.getByText(/角斗蜥/)).toBeVisible();
      jointStrike=settled.targetWeakBreak.jointStrike;
      assert.equal(jointStrike.target.enemyId,311004);
      let expectedBreak='breaking';
      if(jointToughness===1200){
        await expect(table.getByRole('row').filter({hasText:'840'})).toContainText('合击点');
        await expect(table.getByRole('row').filter({hasText:'300'})).toContainText('大合击');
      }else{
        const used=jointStrike.windows.find(row=>row.openedAtMs<=jointAt&&jointAt<=(row.closedAtMs??Infinity));
        assert(used,'the command must be backed by an actual target window');
        if(used.kind==='point')expectedBreak='little-breaking';
        const formatThreshold=new Intl.NumberFormat('zh-CN',{maximumFractionDigits:3});
        await expect(table.getByRole('row').filter({has:page.getByRole('cell',{
          name:formatThreshold.format(used.threshold),exact:true
        })}).first()).toContainText(used.kind==='break'?'大合击':'合击点');
      }
      const breaking=settled.targetWeakBreak.transitions.find(row=>row.to===expectedBreak);
      assert(breaking,`the strike must cause ${expectedBreak}`);
      if(!verifyPetBatch)assert.deepEqual(jointStrike.windows.map(row=>[row.kind,row.openedAtMs,row.closedAtMs]),
        [['point',7600,10280],['break',10280,breaking.timeMs]]);
      if(verifyJointCast){
        const pair=report.getByTestId('cn-report-joint-strike-casts');
        await expect(pair.getByRole('row').filter({hasText:verifyPetBatch?'涂山小玉':'火灵仔'})).toContainText('涂山小玉');
        const source=settled.postCounterInputs.find(row=>row.jointStrike).jointStrike;
        const hero=settled.mainSkillLifecycles.find(row=>row.actionId===source.actionId);
        const pet=settled.nativePets.receipts.find(row=>row.kind==='native-pet-skill-start'&&row.slot===601);
        const heroHits=settled.deltas.filter(row=>row.actionId===source.actionId&&row.trackKey==='enemyHpDamage');
        const petHits=settled.deltas.filter(row=>row.sourceIdentity?.nativePetCastId===pet.nativePetCastId&&row.trackKey==='enemyHpDamage');
        assert.deepEqual([source.timeMs,source.castAtMs,hero.startedAtMs,pet.timeMs],[jointAt,jointAt+220,jointAt+220,jointAt+220]);
        assert(heroHits.length>0&&petHits.length>0&&[...heroHits,...petHits].some(row=>row.hitKey===breaking.causedByHitKey));
        if(selectedPetSource)assert.equal(pet.controlId,selectedJointControl);
        assert.equal(pet.spCost,expectedJointCost);
        assert.equal(pet.energyAfter,pet.energyBefore-expectedJointCost);
        jointCast={source,hero,pet,heroHits,petHits,breaking};
      }
    }
    let immunity;
    if(verifyActionImmunity){
      step='verify displayed immunity start and release';
      const table=report.getByTestId('cn-report-action-immunity');
      await expect(table).toBeVisible();
      immunity=[];
      for(const [elementId,name]of [[700001,'免疫伤害'],[700003,'免疫控制']]){
        const rows=table.locator(`tr[data-native-element-id="${elementId}"]`);
        await expect(rows).toHaveCount(2);
        await expect(rows.first()).toContainText(name);
        await expect(rows.first()).toContainText('生效');
        await expect(rows.last()).toContainText('解除');
        const events=settled.effects.layers.filter(row=>row.elementId===elementId&&row.immunityTagIds?.length);
        assert.deepEqual(events.map(row=>row.timeMs),[1000,2300]);
        immunity.push(...events.map(row=>({elementId,name,timeMs:row.timeMs,kind:row.kind,tagIds:row.immunityTagIds})));
      }
      assert(settled.effects.layers.some(row=>row.elementId===700002&&row.timeMs===1000&&row.valueRaw===998));
      assert(!settled.unhandled.actionEffects.some(row=>row.sourceKey?.endsWith('ast_700000.asset|0')));
    }
    assert.deepEqual(errors,[]);
    const receiptName=receiptPrefix+(verifySummons?`summon-regression-solo-${width}`:verifyTeam?`current-solo-${width}`:
      verifyLoadouts?`loadout-regression-solo-${width}`:verifyDealBreak?`break-regression-solo-${width}`:
        verifyMarkWindow?`mark-window-regression-solo-${width}`:verifyActionImmunity?`action-immunity-${width}`:
          verifyOwnerSp?`owner-sp-regression-solo-${width}`:verifyDamageBuffs?`damage-buffs-regression-solo-${width}`:
            verifyRoleTimers?`role-timers-regression-solo-${width}`:verifyPetCommand?`${petReceiptName}-regression-solo-${width}`:
              verifyJointWindows?`${verifyJointCast?'joint-strike':'joint-windows'}-${width}`:
                verifyEnemyPresets?`enemy-manual-regression-${width}`:`workbench-${width}`);
    await page.screenshot({path:resolve(results,`${receiptName}.png`)});
    step='restore three-test draft';
    const prior=JSON.parse(await readFile(resolve(root,'work/cn-team-switch/fixed-boss-5186-old-draft.json'),'utf8'));
    const legacyPage=await browser.newPage({viewport:{width,height:1080}});
    inspectionPage=legacyPage;
    legacyPage.on('pageerror',error=>errors.push(error.message));
    await legacyPage.addInitScript(({key,value})=>{
      if(localStorage.getItem(key)===null)localStorage.setItem(key,value);
    },{key:prior.draftKey,value:prior.serialized});
    await legacyPage.goto(origin+'/#/workbench');
    await expect(legacyPage.getByText(/dataBuild 2451868 · mechanicsBuild 2160028/)).toHaveCount(1,{timeout:30000});
    if(verifyRoleTimers)await expect(legacyPage.getByText(/三测当前来源/)).toBeVisible();
    const priorActions=legacyPage.locator('[data-testid="workbench-timeline-action"]:not([data-source-triggered-fragment="true"])');
    await expect(priorActions).toHaveCount(prior.actions.length);
    const readPriorActions=()=>priorActions.evaluateAll(els=>els.map(el=>({id:el.dataset.actionId,startMs:Number(el.dataset.startMs)})));
    assert.deepEqual(await readPriorActions(),prior.actions);
    if(verifyLive){
      step='create public scenario from a restored three-test draft';
      const oldTab=legacyPage.locator('[data-testid="workbench-scenario-tab"][aria-selected="true"]');
      const oldScenarioId=await oldTab.getAttribute('data-scenario-id');
      assert(oldScenarioId);
      await legacyPage.getByTestId('cn-boss-release').locator('summary').click();
      await legacyPage.getByTestId('cn-boss-example-empty').click();
      await expect(legacyPage.getByText(/dataBuild 3217420 · mechanicsBuild 3217420/)).toHaveCount(1,{timeout:30000});
      await expect(priorActions).toHaveCount(0);
      await legacyPage.locator(`[data-testid="workbench-scenario-tab"][data-scenario-id="${oldScenarioId}"]`).click();
      await expect(legacyPage.getByText(/dataBuild 2451868 · mechanicsBuild 2160028/)).toHaveCount(1,{timeout:30000});
      await expect(priorActions).toHaveCount(prior.actions.length);
      assert.deepEqual(await readPriorActions(),prior.actions);
    }
    assert.deepEqual(errors,[]);
    await legacyPage.close();
    const receipt={width,entry,source:settled.identity,actions:arranged,totals:settled.totals,savedRestored:true,
      oldDraftRestoredWithBuild:'2451868',...(verifyLive?{publicScenarioCreatedFromRestoredWorkspace:true}:{}),
      ...(immunity?{immunity}:{}),...(jointStrike?{jointStrike}:{}),...(jointCast?{jointCast}:{}),
      pendingDamageActions:settled.pendingDamageActions,actionEffectGaps:settled.unhandled.actionEffects};
    await writeFile(resolve(results,`${receiptName}.json`),JSON.stringify(receipt,null,2)+'\n');
    console.log(JSON.stringify(receipt));
    if(verifyTeam){
      inspectionPage=page;
      step='select cold-water and xiaoyu';
      await report.getByRole('button',{name:/关闭.*报告/}).click();
      await clearAxis();
      const han=101003,xiaoyu=101010;
      await page.getByTestId('workbench-cn-character').selectOption(`hero:${han}`);
      await page.getByTestId('workbench-cn-character-1').selectOption(`hero:${xiaoyu}`);
      await page.getByTestId('cn-team-initial-actor').selectOption(String(han));
      await page.getByTestId('workbench-timeline-duration-select').selectOption('30000');
      await page.getByTestId('workbench-timeline-zoom-input').fill('0.5');
      step='drag team inputs and add switches';
      await choose(han);
      await drag(10100301,0,han,'cn-normal-single-entry');
      await switchAt(xiaoyu,5000);
      await choose(xiaoyu);
      await drag(10101012,10000,xiaoyu);
      await switchAt(han,13000);
      await choose(han);
      await drag(10100312,14500,han);
      await switchAt(xiaoyu,21000);
      await choose(xiaoyu);
      await drag(10101001,22000,xiaoyu,'cn-normal-single-entry');
      step='save team axis and restore';
      await expect(page.getByTestId('cn-team-switch-row')).toHaveCount(3);
      const teamActions=await readActions();
      await page.getByTestId('workbench-save-draft').click();
      await page.reload();
      await ready();
      assert.deepEqual(await readActions(),teamActions);
      step='calculate team axis';
      await page.getByTestId('cn-planning-calculate').click();
      await expect(page.getByTestId('cn-combat-report').getByRole('heading',{name:'公测战斗报告'})).toBeVisible({timeout:60000});
      const teamReport=await page.evaluate(()=>window.publicBetaSmokeReport);
      assert.equal(teamReport.identity.dataBuild,'3217420');
      assert.equal(teamReport.pendingDamageActions.length,0);
      assert.deepEqual(teamReport.teamSwitches.requests.map(({timeMs,accepted})=>[timeMs,accepted]),[[5000,true],[13000,true],[21000,true]]);
      assert.deepEqual(teamReport.teamSwitches.releases.filter(r=>r.triggered).map(r=>r.skillId),[10100322,10101021]);
      assert.equal(teamReport.teamSwitches.releases.filter(r=>r.reason==='star-carry-cooldown').length,2);
      assert(teamReport.totals.enemyHpDamage>0);
      assert.deepEqual(errors,[]);
      await page.screenshot({path:resolve(results,`${receiptPrefix}current-team-${width}.png`)});
      const sample={width,source:teamReport.identity,actions:teamActions,savedRestored:true,totals:teamReport.totals,
        switches:teamReport.teamSwitches.requests,releases:teamReport.teamSwitches.releases.map(({triggered,skillId,reason})=>({triggered,skillId,reason})),
        pendingDamage:teamReport.pendingDamageActions.length,browserErrors:errors};
      await writeFile(resolve(results,`${receiptPrefix}current-team-${width}.json`),JSON.stringify(sample,null,2)+'\n');
      console.log(JSON.stringify(sample));
    }
    if(verifySummons){
      inspectionPage=page;
      step='set up summon axis';
      await report.getByRole('button',{name:/关闭.*报告/}).click();
      await clearAxis();
      const luluka=108002,han=101003,switchMs=9000;
      await page.getByTestId('workbench-cn-character').selectOption(`hero:${luluka}`);
      await page.getByTestId('workbench-cn-character-1').selectOption(`hero:${han}`);
      await page.getByTestId('cn-team-initial-actor').selectOption(String(luluka));
      await page.getByTestId('workbench-timeline-duration-select').selectOption('60000');
      await page.getByTestId('workbench-timeline-zoom-input').fill('0.5');
      await choose(luluka);
      await page.getByTestId('cn-reference-energy').fill('100');
      await page.getByTestId('cn-reference-energy').press('Tab');
      step='drag starburst and switch the owner out';
      await drag(10800213,0,luluka);
      await switchAt(han,switchMs);
      await choose(han);
      await drag(10100312,16000,han);
      step='save and restore summon axis';
      const arranged=await readActions();
      assert.deepEqual(arranged.map(row=>row.startMs).sort((a,b)=>a-b),[0,switchMs,16000]);
      await page.getByTestId('workbench-save-draft').click();
      await page.reload();
      await ready();
      assert.deepEqual(await readActions(),arranged);
      step='check native summon after the switch';
      await page.getByTestId('cn-planning-calculate').click();
      await expect(report.getByTestId('cn-report-summoned-enemies')).toBeVisible({timeout:90000});
      const actual=await page.evaluate(()=>window.publicBetaSmokeReport);
      assert.equal(actual.identity.dataBuild,'3217420');
      assert.deepEqual(actual.pendingDamageActions,[]);
      const active=actual.summonedEnemies.find(enemy=>enemy.unitId===310963&&enemy.damageReadiness.settledHitCount>0);
      assert(active&&active.actorId==='actor-108002'&&active.damageReadiness.complete);
      const lateHits=active.casts.flatMap(cast=>cast.directDamage.settledHits).filter(hit=>hit.timeMs>switchMs).length;
      assert(lateHits>0,'NPC unexpectedly stopped dealing damage after switching its owner out');
      assert.deepEqual(errors,[]);
      const sample={width,source:actual.identity,actions:arranged,savedRestored:true,totals:actual.totals,unitId:active.unitId,
        ownerActorId:active.actorId,settledHits:active.damageReadiness.settledHitCount,lateHits,destroyedAtMs:active.destroyedAtMs,
        pendingDamage:actual.pendingDamageActions.length,browserErrors:errors};
      await page.screenshot({path:resolve(results,`${receiptPrefix}current-summons-${width}.png`)});
      await writeFile(resolve(results,`${receiptPrefix}current-summons-${width}.json`),JSON.stringify(sample,null,2)+'\n');
      console.log(JSON.stringify(sample));
    }
    if(verifyPetCommand){
      step='select the public companion and its signature level';
      const petDefinition=selectedPetSource??JSON.parse(await readFile(resolve(root,
        `src/data/generated/cn-pet-sources/cn-pc-3217420-planning/pet-source-${selectedPetId}.json`),'utf8'));
      await report.getByRole('button',{name:/关闭.*报告/}).click();
      await clearAxis();
      await choose(101010);
      const command=page.locator('[data-testid="workbench-skill-entry"][data-skill-id="10101016"]');
      await expect(command).toHaveCount(0);
      if(verifyPetTimeline){
        await page.getByTestId('workbench-direct-kibo-picker').click();
        await expect(page.getByTestId('cn-pet-select')).toBeFocused();
      }
      const petSelect=page.getByTestId('cn-pet-select');
      const selectablePetCount=await petSelect.locator('option').evaluateAll(options=>
        options.filter(option=>!option.disabled&&/^[1-9]\d*$/.test(option.value)).length);
      await petSelect.selectOption(String(selectedPetId));
      const level=page.getByTestId('cn-pet-level');
      await level.fill('81');
      await level.press('Tab');
      const initialHp=page.getByTestId('cn-initial-hp-percent');
      const initialEnergy=page.getByTestId('cn-reference-energy');
      if(verifyPetBatch)await initialHp.fill('60');
      if(verifyPetResource||verifyPetTerrain)await initialEnergy.fill('0');
      if(verifyPetLateTrigger||verifyPetTargetTimer||verifyPetLockPoint||verifyPetBallisticForm||verifyPetTimedSignature)
        await page.getByTestId('workbench-timeline-duration-select').selectOption('60000');
      await expect(command).toHaveCount(1);
      step='drag a public pet command and restore the draft';
      const normalStarts=verifyPetLockPoint||verifyPetBallisticForm?[1000,6000,11000,16000,21000,26000]:
        verifyPetFormTimer?[6500,13000]:verifyPetForms?[1000,7000,13000]:verifyPetOrdinary?[1000]:[];
      if(verifyPetOrdinary){
        for(const [index,start]of normalStarts.entries()){
          await drag(10101001,start);
          await expect(actions).toHaveCount(5*(index+1),{timeout:timelineTimeout});
        }
      }
      const heroStar=page.locator('[data-testid="workbench-timeline-action"][data-lane-id="actor-101010"][data-skill-id="10101012"]');
      const commandBlock=page.locator('[data-testid="workbench-timeline-action"][data-lane-id="kibo-actor-101010"][data-skill-id="10101016"]');
      const followups=page.locator('[data-testid="workbench-timeline-action"][data-lane-id="kibo-actor-101010"][data-source-triggered-fragment="true"]');
      let commandAt=verifyPetLateTrigger||verifyPetBallisticForm?43000:verifyPetOpening?0:verifyPetLockPoint?30000:
        verifyPetFormTimer?1000:verifyPetForms?23000:verifyPetOrdinary?9000:1000,overlap,multiMove;
      if(verifyPetTimeline){
        step='observe automatic Pet follow-ups and prepare a Hero action that overlaps the signature';
        await expect(followups.first()).toHaveAttribute('data-read-only','true');
        await drag(10101012,8200);
      }
      if(verifyPetLinks)await drag(10101012,5200);
      await drag(10101016,commandAt);
      await expect(actions).toHaveCount(5*normalStarts.length+1+Number(verifyPetTimeline||verifyPetLinks));
      if(verifyPetTimeline){
        await expect(commandBlock).toHaveAttribute('data-timing-status','computed');
        await expect(page.locator('[data-lane-id="actor-101010"][data-skill-id="10101016"]')).toHaveCount(0);
        step='check the live conflict for a second command and cancel the drop';
        await drag(10101016,9500,101010,'workbench-skill-entry',async()=>{
          const feedback=page.getByTestId('cn-drag-feedback');
          await expect(feedback).toHaveAttribute('data-status','blocked',{timeout:30000});
          await expect(feedback).toContainText('奇波仍在施技');
        });
        await expect(actions).toHaveCount(7);
        step='drag a mixed selection on the Hero and Pet lanes';
        await heroStar.click();
        await commandBlock.click({modifiers:['Control']});
        const heroBefore=await readTime(heroStar),petBefore=await readTime(commandBlock);
        await moveBlock(commandBlock,400);
        commandAt=await readTime(commandBlock);
        const heroAt=await readTime(heroStar);
        assert(commandAt>petBefore);
        assert.equal(heroAt-heroBefore,commandAt-petBefore);
        multiMove={heroBefore,petBefore,heroAt,petAt:commandAt};
        const heroEnd=heroAt+Number(await heroStar.getAttribute('data-duration-ms'));
        assert(heroAt<commandAt&&heroEnd>commandAt);
        overlap={heroAt,heroEnd,commandAt,petEnd:commandAt+Number(await commandBlock.getAttribute('data-duration-ms'))};
      }
      const arranged=await readActions();
      const plannedCommandId=await commandBlock.getAttribute('data-action-id');
      assert.equal(arranged.find(row=>row.id===plannedCommandId)?.startMs,commandAt);
      await page.getByTestId('workbench-save-draft').click();
      await page.reload();
      await ready();
      await expect(page.getByTestId('cn-pet-select')).toHaveValue(String(selectedPetId));
      await expect(level).toHaveValue('81');
      await expect(page.getByTestId('cn-pet-initial-sp')).toHaveValue('100');
      if(verifyPetBatch)await expect(initialHp).toHaveValue('60');
      if(verifyPetResource||verifyPetTerrain)await expect(initialEnergy).toHaveValue('0');
      assert.deepEqual(await readActions(),arranged);
      if(verifyPetTimeline){
        await expect(commandBlock).toHaveAttribute('data-start-ms',String(commandAt));
        await expect(followups.first()).toBeAttached();
        await commandBlock.scrollIntoViewIfNeeded();
        await page.screenshot({path:resolve(results,`${receiptPrefix}pet-timeline-tracks-${width}.png`)});
      }
      step='check the public companion in the calculated report';
      await page.getByTestId('cn-planning-calculate').click();
      const pets=report.getByTestId('cn-report-pets');
      await expect(pets).toBeVisible({timeout:Math.max(90000,reportTimeout)});
      await expect(pets.getByText(new RegExp(petDefinition.pet.name)).first()).toBeVisible();
      const actual=await page.evaluate(()=>window.publicBetaSmokeReport);
      assert.equal(actual.identity.dataBuild,'3217420');
      const ordinaryAtObservation=await checkObservation(actual);
      let linked;
      if(verifyPetLinks){
        step='check real link damage and its source effect on the Pet lane';
        linked=verifyPetLinkedSegments(actual,petDefinition);
        for(const castId of linked.casts){
          const block=followups.and(page.locator(`[data-action-id="${castId}"]`));
          await expect(block).toHaveAttribute('data-read-only','true');
        }
      }
      let spatialStops;
      if(verifyPetStops){
        step='check the Pet hit and child birth already settled before its possible movement change';
        spatialStops=verifyPetSpatialStops(actual);
        for(const castId of spatialStops.ordinaryCasts){
          const block=followups.and(page.locator(`[data-action-id="${castId}"]`));
          await expect(block).toHaveAttribute('data-read-only','true');
        }
      }
      if(verifyPetTimeline){
        const commandId=await commandBlock.getAttribute('data-action-id');
        assert(!actual.mainSkillLifecycles.some(life=>life.actionId===commandId));
        assert.equal(actual.nativePets.receipts.find(row=>row.id===commandId)?.admitted,true);
      }
      const starts=actual.nativePets.receipts.filter(row=>row.kind==='native-pet-skill-start'&&[205,206].includes(row.slot));
      const levelAt81=Math.max(1,...petDefinition.sourceTables.pet_skill.filter(row=>row.petLevel<=81).map(row=>row.skillLevel));
      assert.deepEqual(starts.map(row=>[row.slot,row.skillId,row.skillLevel,row.energyBefore,row.energyAfter]),
        [[205,petDefinition.slots[205].skillId,1,100,100],[206,petDefinition.slots[206].skillId,levelAt81,100,0]]);
      if(verifyPetOpening)assert.equal(starts[0].timeMs,0);
      const hits=actual.deltas.filter(row=>row.trackKey==='enemyHpDamage'&&row.sourceIdentity?.nativePetInstanceId&&
        row.sourceIdentity.skillId===petDefinition.slots[206].skillId);
      const signature=starts.find(row=>row.slot===206);
      let summonedItem;
      if(verifyPetItem){
        const item=actual.summonedItems.find(entry=>entry.origin?.nativePetCastId===signature.nativePetCastId);
        assert(item&&petDefinition.summonSource.items.some(row=>row.id===item.unitId));
        assert.equal(item.skillLevel,signature.skillLevel);
        assert.equal(item.attributeSnapshot.ownerEntityId,signature.nativePetInstanceId);
        assert(item.playerStopped&&item.destroyedAtMs===Math.min(item.expiresAtMs,item.graphDestroyAtMs));
        const strikes=actual.deltas.filter(row=>row.sourceIdentity?.summonedItemInstanceId===item.instanceId&&row.trackKey==='enemyHpDamage');
        assert(strikes.length>0&&strikes.every(row=>row.actionId===null&&row.delta>0&&
          row.sourceIdentity.executionEntityId===item.instanceId&&row.sourceIdentity.attackerEntityId===signature.nativePetInstanceId&&
          row.timeMs>=item.timeMs&&row.timeMs<item.destroyedAtMs));
        await expect(report.getByTestId('cn-report-summoned-settlements').locator(`[data-item-instance-id="${item.instanceId}"]`))
          .toContainText(petDefinition.pet.name);
        summonedItem={unitId:item.unitId,skillId:item.skillId,skillLevel:item.skillLevel,birth:item.timeMs,
          destroyedAtMs:item.destroyedAtMs,hits:strikes.map(row=>({timeMs:row.timeMs,damage:row.delta,sourceIdentity:row.sourceIdentity}))};
      }
      const heals=actual.effects.actorHealing.filter(row=>row.nativePetHealingCastId===signature?.nativePetCastId&&row.appliedHealing>0);
      const dotHits=hits.filter(row=>row.sourceIdentity.sourceTimeTrigger?.dotSnapshot);
      const periodicHeals=actual.effects.actorHealing.filter(row=>row.nativePetHealingCastId===signature?.nativePetCastId&&
        row.generated>0&&row.timeTrigger?.policy==='source-pet-time-loop-heal-reference');
      if(verifyPetDot){
        const stop=actual.nativePets.stops.find(row=>row.nativePetCastId===signature?.nativePetCastId);
        assert(dotHits.length>1&&stop&&dotHits.some(row=>row.timeMs>stop.timeMs&&row.delta>0),
          '周期伤害须在奇波特技结束后仍有实际命中');
      }
      let targetTimer;
      if(verifyPetTargetTimer){
        const checks=actual.effects.targetElements.filter(row=>row.kind==='target-time-once-trigger'&&row.nativePetCastId===signature.nativePetCastId);
        const immunities=actual.effects.targetElements.filter(row=>row.kind==='target-specific-immunity'&&row.nativePetCastId===signature.nativePetCastId);
        const settled=actual.effects.targetTimeHits.filter(row=>dotHits.some(hit=>hit.hitKey===row.hitKey)&&row.enemyToughnessDamage>0);
        assert(checks.some(row=>row.passed)&&checks.some(row=>!row.passed)&&checks.every(row=>row.count===1));
        assert(immunities.some(row=>row.filteredElementIds.length>0)&&settled.length>1);
        await expect(report.getByTestId('cn-report-target-time-hits')).toBeVisible();
        targetTimer={checks,immunities,settledCount:settled.length,firstToughness:settled[0].enemyToughnessDamage};
      }
      if(verifyPetHealTimer){
        assert(periodicHeals.some(row=>row.actorId===signature?.actorId&&row.appliedHealing>0)&&
          periodicHeals.some(row=>row.nativeEntityKind==='pet'),'周期治疗须覆盖实际受疗角色和奇波');
      }
      const petRecovery=(actual.nativePets.directRecovery??[]).filter(row=>row.nativePetCastId===signature?.nativePetCastId&&row.applied>0);
      const heroRecovery=actual.deltas.filter(row=>row.trackKey==='selfEnergyChange'&&row.sourceIdentity?.nativePetResourceCastId===signature?.nativePetCastId&&row.delta>0);
      const signatureModifiers=(actual.effects.petModifiers??[]).filter(row=>row.nativePetCastId===signature?.nativePetCastId);
      const signatureControls=(actual.effects.targetElements??[]).filter(row=>row.nativePetCastId===signature?.nativePetCastId&&
        ['target-taunt-reference','target-control-reference'].includes(row.kind)&&row.durationMs>0);
      const signatureShields=(actual.effects.layers??[]).filter(row=>row.nativePetCastId===signature?.nativePetCastId&&
        row.kind==='native-source-shield'&&row.amount>0);
      const elementalChecks=(actual.effects.layers??[]).filter(row=>row.nativePetCastId===signature?.nativePetCastId&&row.elementalCondition);
      const hpChecks=(actual.effects.layers??[]).filter(row=>row.nativePetCastId===signature?.nativePetCastId&&
        ['native-pet-before-element','native-pet-hp-on-acquire'].includes(row.kind));
      if(verifyPetElemental){
        assert(elementalChecks.some(row=>row.targetEntityId===signature.nativePetInstanceId&&row.elementalCondition.passed)&&
          elementalChecks.some(row=>row.targetEntityId===signature.actorId&&!row.elementalCondition.passed),
          '奇波及角色须按实际收到的元素条件分别判定');
      }
      if(verifyPetShields){
        assert.deepEqual(new Set(signatureShields.map(row=>row.targetEntityId)),new Set([signature.actorId,signature.nativePetInstanceId]));
        for(const shield of signatureShields){
          const {history}=actual.actorShields[shield.targetEntityId];
          const expiresAt=shield.lifetimeReference?.expiresAtMs;
          const replaced=history.some(event=>event.operation==='grant'&&event.replaced?.includes(shield.nativeShieldInstanceId)&&event.timeMs<=expiresAt);
          const expired=history.some(event=>event.operation==='remove'&&event.shieldId===shield.nativeShieldInstanceId&&event.timeMs===expiresAt);
          assert(history.some(event=>event.operation==='grant'&&event.shieldId===shield.nativeShieldInstanceId)&&(replaced||expired));
        }
      }
      if(verifyPetOpening)assert(hpChecks.some(row=>row.passed&&row.targetEntityId===signature.nativePetInstanceId),
        '开场特技需要按实际奇波生命状态执行附加条件');
      const alternate=actual.nativePets.receipts.filter(row=>row.kind==='native-pet-skill-start'&&row.formIndex>0);
      const unboundContacts=(actual.nativePets.unboundContacts??[]).filter(row=>row.nativePetCastId===signature?.nativePetCastId);
      let friendlyContacts;
      if(verifyPetFriendlyContact){
        friendlyContacts=[...(actual.nativePets.friendlyContacts??[]),...(actual.nativePets.friendlyDirectContacts??[])]
          .filter(row=>row.nativePetCastId===signature?.nativePetCastId);
        assert.deepEqual(unboundContacts,[]);
        assert.deepEqual(new Set(friendlyContacts.map(contact=>contact.targetId)),new Set([signature.actorId,signature.nativePetInstanceId]));
        assert(signatureModifiers.every(row=>row.targetKind!=='enemy'));
        const contactTable=pets.getByTestId('cn-report-pet-friendly-contact');
        await contactTable.locator('summary').click();
        for(const targetId of [signature.actorId,signature.nativePetInstanceId])
          await expect(contactTable.locator(`tr[data-pet-contact-target="${targetId}"]`).first()).toBeVisible();
        if(friendlyContacts.some(contact=>contact.controlId!=null)){
          await expect(contactTable.getByText('技能范围').first()).toBeVisible();
          assert(heals.some(row=>row.actorId===signature.actorId&&row.appliedHealing>0));
          assert(actual.effects.actorHealing.some(row=>row.nativePetHealingCastId===signature.nativePetCastId&&
            row.actorId===signature.nativePetInstanceId&&row.generated>0&&row.appliedHealing===0&&row.overHeal>0));
        }
      }
      let sweptAlly;
      if(verifyPetSweptAlly){
        const poses=new Map(actual.bulletPoses.filter(row=>row.launchRoot&&
          row.emitterOwner?.instanceId===signature.nativePetInstanceId).map(row=>[row.bulletInstanceId,row]));
        const matches=actual.bulletSweptContacts.flatMap(row=>{
          const pose=poses.get(row.bulletInstanceId);
          if(!pose||!row.contacts.includes(signature.actorId))return [];
          const contact=actual.nativePets.friendlyContacts.find(c=>c.bulletId===pose.bulletId&&
            c.id.startsWith(`${row.bulletInstanceId}:`)&&c.targetId===signature.actorId&&c.timeMs===row.timeMs);
          const healing=actual.effects.actorHealing.find(heal=>heal.nativePetHealingCastId===contact?.nativePetCastId&&
            heal.nativePetHealingInstanceId===signature.nativePetInstanceId&&heal.actorId===signature.actorId&&heal.timeMs===row.timeMs);
          return contact&&healing?[{bulletId:pose.bulletId,elementId:healing.elementId,recipient:contact.targetId,
            timeMs:row.timeMs,generated:healing.generated,applied:healing.appliedHealing}]:[];
        });
        assert(matches.some(row=>row.applied>0),'友方扫掠弹须把治疗实际交给接触角色');
        assert.equal(actual.nativePets.unboundContacts?.length??0,0);
        if(!verifyPetFriendlyContact)await pets.getByTestId('cn-report-pet-friendly-contact').locator('summary').click();
        const table=page.getByTestId('cn-report-actor-healing');
        await expect(table).toBeVisible();
        for(const {elementId}of matches){
          const displayed=table.locator(`tr[data-heal-element-id="${elementId}"]`).first();
          await expect(displayed.locator('td').nth(1)).toHaveText(petDefinition.pet.name);
        }
        sweptAlly=matches;
      }
      if(verifyPetCampPending){
        await expect(pets.getByTestId('cn-report-pet-contact-pending')).toBeVisible();
        assert(unboundContacts.some(row=>row.bulletFilterType===2));
        const withheldElements=new Set(unboundContacts.flatMap(contact=>petDefinition.bulletGraph.bullets.find(b=>
          b.bulletId===contact.bulletId)?.branches.flatMap(branch=>branch.actions.flatMap(action=>
            action.actionType===0?action.elements.map(element=>element.elementId):[]))??[]));
        assert(withheldElements.size>0);
        assert(actual.effects.targetElements.every(row=>!withheldElements.has(row.elementId)));
        assert(hits.every(hit=>!unboundContacts.some(contact=>hit.sourceIdentity.nativePetBulletInstanceId===contact.bulletInstanceId)));
      }
      let terrainDeployment;
      if(verifyPetTerrain){
        step='check the signature terrain deployment and resource receiver';
        const sources=(petDefinition.launchRootCurves??[]).flatMap(row=>row.shooterSources).filter(row=>row.controlId===signature.controlId);
        const roots=actual.nativePets.terrainDeployments.filter(row=>row.nativePetCastId===signature.nativePetCastId);
        assert(sources.length>0&&roots.length===sources.length);
        assert.deepEqual(unboundContacts,[]);
        for(const row of roots){
          assert(row.resolved&&sources.some(source=>source.bulletId===row.bulletId));
          const children=row.children.filter(child=>child.parentBulletInstanceId===row.bulletInstanceId);
          assert(children.length&&children.every(child=>child.bornTimeMs===row.timeMs));
        }
        const withReceivers=roots.filter(row=>row.receivers.includes(signature.actorId));
        if(withReceivers.length){
          assert(heals.some(row=>row.actorId===signature.actorId&&row.appliedHealing>0)&&heroRecovery.some(row=>row.delta>0));
        }else{
          assert(!heals.length&&!heroRecovery.length&&roots.every(row=>row.receivers.length===0&&
            row.children.every(child=>child.stopCause==='lifetime')));
        }
        const table=pets.getByTestId('cn-report-pet-terrain');
        await table.locator('summary').click();
        for(const id of new Set(roots.map(row=>row.bulletId))){
          const rows=table.locator(`tr[data-pet-terrain-bullet="${id}"]`);
          await expect(rows).toHaveCount(roots.filter(row=>row.bulletId===id).length);
          await expect(rows.first()).toContainText('已结束');
        }
        terrainDeployment={roots:roots.length,children:roots.reduce((sum,row)=>sum+row.children.length,0),
          resolved:roots.every(row=>row.resolved),heroContacts:withReceivers.length,
          healing:heals.reduce((sum,row)=>sum+row.appliedHealing,0),heroSp:heroRecovery.reduce((sum,row)=>sum+row.delta,0)};
      }
      if(verifyPetResource)assert(petRecovery.length&&heroRecovery.length,'同一特技需要在两个资源账本产生实际到账');
      let bulletPack;
      if(verifyPetBulletPack){
        step='check the bullet mark pack caster and result';
        const snapshots=actual.effects.consumePacks.filter(row=>row.nativePetCastId===signature.nativePetCastId);
        assert(snapshots.length>0&&snapshots.every(row=>row.nativePetInstanceId===signature.nativePetInstanceId&&
          row.nativePetBulletInstanceId&&row.hasExecutedTarget&&row.admission?.admitted!==false),'缺少实际奇波弹体命中与印记检查');
        for(const snapshot of snapshots){
          const element=petDefinition.objects.find(row=>row.data.fields.elementConfigId===snapshot.elementId);
          assert(element&&snapshot.consumedCount===(element.data.fields.consume?snapshot.selectedCount:0));
        }
        if(snapshots.some(row=>row.selectedCount>0))assert(actual.effects.commonMarkHits.some(row=>
          row.sourceIdentity?.nativePetCastId===signature.nativePetCastId&&row.enemyHpDamage>0));
        const table=report.getByTestId('cn-report-consume-packs');
        await table.locator(':scope > summary').click();
        const rows=table.locator(`tr[data-pack-pet-cast="${signature.nativePetCastId}"]`);
        await expect(rows).toHaveCount(snapshots.length);
        await expect(rows.first()).toContainText(petDefinition.pet.name);
        await expect(rows.first()).toContainText(snapshots[0].selectedCount?'有印记':'无印记');
        bulletPack=snapshots.map(row=>({elementId:row.elementId,timeMs:row.timeMs,selected:row.selectedCount,removed:row.consumedCount}));
      }
      let groundedSector,petTypeImmunity;
      if(verifyPetGroundedSector){
        const poses=(actual.bulletPoses??[]).filter(row=>row.groundPolicy&&row.sectorSlot&&
          row.emitterOwner?.instanceId===signature.nativePetInstanceId&&row.timeMs>=signature.timeMs);
        assert(poses.length>=3&&new Set(poses.map(row=>row.sectorSlot.yawDegrees)).size>=3);
        const ids=new Set(poses.map(row=>row.bulletInstanceId));
        const checks=(actual.bulletSpatialConditions??[]).filter(row=>ids.has(row.bulletInstanceId)&&
          row.policy==='source-fixed-boss-native-lock-point-distance-reference');
        assert(checks.some(row=>row.passed)&&checks.some(row=>!row.passed));
        const changes=actual.bulletMovementChanges.filter(row=>ids.has(row.bulletInstanceId)&&row.referenceState);
        assert(changes.length>0&&changes.some(row=>row.referenceState.groundMode===2));
        groundedSector={poses,checks:checks.filter(row=>row.passed).slice(0,8),changeCount:changes.length,
          changes:changes.slice(0,12),hits:hits.length};
      }
      if(verifyPetTypeImmunity){
        petTypeImmunity=(actual.effects.layers??[]).filter(row=>row.kind==='native-timed-type-filter'&&
          row.nativePetCastId===signature.nativePetCastId&&row.targetEntityId===signature.nativePetInstanceId);
        const active=petTypeImmunity.find(row=>row.immunityElementTypes?.length&&row.parentElementId&&row.expiresAtMs>row.timeMs);
        assert(active);
        const immunity=report.getByTestId('cn-report-action-immunity').locator(`tr[data-native-element-id="${active.elementId}"]`).first();
        await expect(immunity).toContainText('秒到期');
      }
      let targetHealthHit;
      if(verifyPetTargetHealth){
        const sources=new Set(petDefinition.objects.filter(row=>row.data.fields.formulaParams?.fields?.function_2===50081601)
          .map(row=>row.data.fields.elementConfigId));
        const hit=hits.find(row=>sources.has(row.sourceIdentity.elementConfigId));
        assert(hit?.delta>0,'当前生命公式的伤害叶须实际执行');
        const state=actual.snapshots.find(row=>row.hitKey===hit.hitKey&&row.trackKey==='enemyHpDamage');
        assert(state.before.enemyHp.currentValue<state.before.enemyHp.initialValue);
        assert.equal(state.before.enemyHp.currentValue-state.after.enemyHp.currentValue,hit.delta);
        targetHealthHit={elementId:hit.sourceIdentity.elementConfigId,damage:hit.delta,before:state.before.enemyHp,after:state.after.enemyHp};
      }
      let triggeredCast;
      if(verifyPetTriggeredCast){
        const successor=actual.nativePets.receipts.find(row=>row.kind==='native-pet-skill-start'&&
          row.nativePetSkillTrigger?.originCastId===signature.nativePetCastId);
        assert(successor);
        const receipt=actual.nativePets.receipts.find(row=>row.kind==='native-pet-triggered-cast-receipt'&&row.id===successor.nativePetSkillTrigger.id);
        assert(receipt?.admitted&&receipt.timeMs===successor.timeMs);
        const damage=actual.deltas.filter(row=>row.trackKey==='enemyHpDamage'&&row.sourceIdentity?.nativePetCastId===successor.nativePetCastId);
        assert(damage.some(row=>row.delta>0));
        const row=page.locator(`[data-testid="workbench-timeline-action"][data-action-id="${successor.nativePetCastId}"]`);
        await expect(row).toHaveAttribute('data-lane-id','kibo-actor-101010');
        await expect(row).toHaveAttribute('data-read-only','true');
        await expect(pets.getByText('奇波派生技',{exact:true})).toBeVisible();
        if(verifyPetLateTrigger){
          const marker=actual.effects.layers.find(row=>row.elementId===520168005&&row.kind==='native-property-layer-injection'&&row.applied);
          assert(marker&&marker.timeMs>=40000&&marker.timeMs<successor.timeMs);
        }else{
          const hit=actual.deltas.find(row=>row.trackKey==='enemyHpDamage'&&row.hitKey===successor.nativePetSkillTrigger.causedByHitKey);
          assert(hit&&hit.timeMs===successor.timeMs&&hit.sourceIdentity.nativePetCastId===signature.nativePetCastId);
        }
        triggeredCast={receipt,successor,hits:damage.length};
      }
      if(verifyPetForms)assert(alternate.some(start=>actual.deltas.some(row=>row.trackKey==='enemyHpDamage'&&
        row.sourceIdentity?.nativePetCastId===start.nativePetCastId&&row.delta>0)),'非默认形态需要在网页回放中实际造成伤害');
      let ballistics;
      if(verifyPetBallisticForm){
        step='verify the delayed projectile damage of the alternate Pet form';
        ballistics=verifyPetBallistics(actual);
        for(const castId of ballistics.castIds){
          const block=followups.and(page.locator(`[data-action-id="${castId}"]`));
          await expect(block).toHaveAttribute('data-read-only','true');
        }
      }
      const nativeRange=verifyNativeRange?verifyPetNativeRange(actual):null;
      const ownRestore=verifyOwnRestore?verifyPetOwnRestore(actual,selectedPetId):null;
      if(ownRestore){
        step='verify the Pet healer and recipient in the combat report';
        const healing=page.getByTestId('cn-report-actor-healing');
        await expect(healing).toBeVisible();
        const rows=healing.locator(`tr[data-heal-element-id="${ownRestore.elementId}"]`);
        await expect(rows).toHaveCount(ownRestore.restores.length);
        for(const row of await rows.all()){
          await expect(row.locator('td').nth(1)).toHaveText(ownRestore.label);
          await expect(row.locator('td').nth(2)).toHaveText(ownRestore.label);
        }
      }
      let lockPoint;
      if(verifyPetLockPoint){
        const poses=(actual.bulletPoses??[]).filter(row=>row.launchRoot&&row.emitterOwner?.instanceId===signature.nativePetInstanceId);
        const byId=new Map(poses.map(row=>[row.bulletInstanceId,row]));
        const checks=(actual.bulletSpatialConditions??[]).filter(row=>byId.has(row.bulletInstanceId)&&
          row.type===7&&row.policy==='source-fixed-boss-native-lock-point-distance-reference');
        const projectiles=new Map(petDefinition.bulletGraph.bullets.map(row=>[row.bulletId,row]));
        assert(checks.length>0,'实际弹体须执行原生锁点距离判定');
        for(const row of checks){
          const condition=projectiles.get(byId.get(row.bulletInstanceId).bulletId).branches[row.branchIndex].conditions[row.index];
          assert.equal(row.passed,row.value<=Math.fround(condition.targetPosDistance));
        }
        const forms=[...new Set(petDefinition.alternateForms.map(row=>row.program.formIndex))].sort((a,b)=>a-b);
        for(const index of forms){
          const active=alternate.find(row=>row.formIndex===index&&actual.deltas.some(delta=>delta.trackKey==='enemyHpDamage'&&
            delta.sourceIdentity?.nativePetCastId===row.nativePetCastId&&delta.delta>0));
          assert(active&&poses.some(pose=>pose.launchRoot.formIndex===index));
          await expect(pets.locator(`tr[data-pet-form-index="${index}"][data-time-ms="${active.timeMs}"]`)).toContainText(`形态 ${index+1}`);
        }
        lockPoint={forms,firesFromRoot:poses.some(row=>!row.launchRoot.boneName),firesFromBone:poses.some(row=>row.launchRoot.boneName),
          evaluated:checks.length,passed:checks.filter(row=>row.passed).length};
      }
      let formTimer;
      if(verifyPetFormTimer){
        const armed=actual.nativePets.formEvents.find(row=>row.kind==='native-pet-form-timer'&&row.nativePetCastId===signature.nativePetCastId&&row.passed);
        const form=alternate.find(row=>row.timeMs>armed?.timeMs&&row.slot<200);
        assert(form&&armed.count===1,'计时结束后须实际改用普攻形态');
        const tableRow=pets.locator(`tr[data-pet-form-index="${form.formIndex}"][data-time-ms="${form.timeMs}"]`);
        await expect(tableRow).toContainText(`形态 ${form.formIndex+1}`);
        await expect(page.locator(`[data-testid="workbench-timeline-action"][data-action-id="${form.nativePetCastId}"]`))
          .toHaveAttribute('data-lane-id','kibo-actor-101010');
        formTimer={armed,form};
      }
      let timedSignature;
      if(verifyPetTimedSignature){
        const events=actual.nativePets.formEvents.filter(event=>event.nativePetCastId===signature.nativePetCastId);
        const selection=events.filter(event=>event.kind==='native-pet-skill-form-selected');
        const indexes=[0,...petDefinition.alternateForms.map(form=>form.requestedSkillIndex).sort((a,b)=>a-b)];
        assert.deepEqual(selection.map(event=>event.requestedSkillIndex),indexes);
        const delays=events.filter(event=>event.kind==='native-pet-form-timer'&&event.passed).map(event=>
          petDefinition.objects.find(row=>row.data.fields.elementConfigId===event.elementId).data.fields.triggerParam2);
        assert.deepEqual(delays,[20000,40000]);
        const changes=pets.getByTestId('cn-report-pet-form-changes');
        await changes.locator('summary').click();
        for(const {requestedSkillIndex:index,timeMs} of selection){
          const row=changes.locator(`tr[data-pet-form-selection="${index}"][data-time-ms="${timeMs}"]`);
          await expect(row).toBeVisible();
          await expect(row).toContainText(`形态 ${index+1}`);
        }
        timedSignature={selection:selection.map(({requestedSkillIndex,timeMs})=>({requestedSkillIndex,timeMs})),delays};
      }
      let frozenControl;
      if(verifyPetFrozenControl){
        const frozen=signatureControls.filter(event=>event.controlPreset==='frozen');
        assert(frozen.length>0,'特技必须施加真实冻结');
        const table=report.getByTestId('cn-report-pet-frozen');
        frozenControl=[];
        for(const start of frozen){
          const end=actual.effects.targetElements.find(event=>event.kind==='target-frozen-end'&&event.controlEventId===start.id);
          assert(end&&end.nativePetCastId===start.nativePetCastId&&end.timeMs>start.timeMs);
          const source=[...petDefinition.objects,...petDefinition.bulletGraph.elementSources].find(element=>
            element.data.fields.elementConfigId===start.elementId);
          assert(source);
          const children=source.data.fields.injectElementAfterFrozen.filter(ref=>!ref.null);
          const release=actual.deltas.filter(row=>row.sourceIdentity?.sourceControlRelease?.controlEventId===start.id);
          assert.equal(release.length,children.length);
          assert(release.every(row=>row.trackKey==='enemyHpDamage'&&row.delta===0&&row.timeMs===end.timeMs&&
            row.sourceIdentity.nativePetCastId===start.nativePetCastId));
          const row=table.locator(`tr[data-frozen-start-ms="${start.timeMs}"][data-frozen-end-ms="${end.timeMs}"]`);
          await expect(row).toBeVisible();
          if(end.reason==='cover-replaced')await expect(row).toContainText('覆盖重施');
          if(release.length)await expect(row).toContainText('0 伤害');
          frozenControl.push({elementId:start.elementId,appliedAtMs:start.timeMs,endedAtMs:end.timeMs,reason:end.reason,releaseAttacks:release.length});
        }
      }
      let sphereCollision;
      if(verifyPetSphereCollision){
        const contact=actual.bulletControllerContacts.find(row=>row.method==='stationary-sphere-sweep-reference'&&
          row.nativePetInstanceId===signature.nativePetInstanceId&&row.contacts?.includes('target'));
        assert(contact&&contact.targetBodyEnemyId===311004);
        const branches=actual.bulletSpatialConditions.filter(row=>row.bulletInstanceId===contact.bulletInstanceId&&
          row.type===2&&row.timeMs===contact.timeMs);
        const chosen=branches.find(row=>row.passed);
        assert(chosen&&branches.some(row=>!row.passed));
        const hit=actual.deltas.find(row=>row.trackKey==='enemyHpDamage'&&row.delta>0&&row.timeMs===contact.timeMs&&
          row.sourceIdentity?.nativePetBulletInstanceId===contact.bulletInstanceId);
        assert(hit);
        const root=actual.bulletPoses.find(row=>row.bulletInstanceId===contact.bulletInstanceId);
        const source=petDefinition.bulletGraph.bullets.find(row=>row.bulletId===root?.bulletId);
        assert(source?.branches.find(row=>row.index===chosen.branchIndex)?.actions.every(action=>action.actionType!==0||
          action.elements.some(element=>element.elementId===hit.sourceIdentity.elementConfigId)));
        const table=report.getByTestId('cn-report-pet-sphere-collision');
        await table.locator('summary').click();
        const row=table.locator(`tr[data-sphere-collision-instance-id="${contact.bulletInstanceId}"][data-sphere-collision-time-ms="${contact.timeMs}"]`);
        await expect(row).toBeVisible();
        await expect(row).toHaveAttribute('data-sphere-collision-distance',String(chosen.value));
        sphereCollision={bulletId:root.bulletId,timeMs:contact.timeMs,distance:chosen.value,body:contact.targetBodyEnemyId,
          elementId:hit.sourceIdentity.elementConfigId,damage:hit.delta,branches:branches.map(({branchIndex,passed})=>[branchIndex,passed])};
      }
      let returningContact;
      if(verifyPetReturningContact){
        step='verify the returning projectiles, recipient filtering and applied modifiers';
        const shots=petDefinition.launchRootCurves.flatMap(contract=>contract.shooterSources)
          .filter(row=>row.controlId===signature.controlId&&row.formIndex===(signature.formIndex??0));
        assert(shots.length>0);
        const owned=new Set(hits.map(row=>row.sourceIdentity.nativePetBulletInstanceId));
        assert.equal(owned.size,shots.length);
        const probes=[...owned].map(id=>actual.bulletSpatialConditions.find(row=>
          row.policy==='source-pet-owner-capsule-probe'&&row.passed&&row.bulletInstanceId===id));
        assert(probes.every(Boolean));
        for(const probe of probes){
          assert.deepEqual(probe.targetIds,[signature.nativePetInstanceId]);
          assert(hits.some(hit=>hit.sourceIdentity.nativePetBulletInstanceId===probe.bulletInstanceId&&hit.timeMs<probe.timeMs));
        }
        const returns=report.getByTestId('cn-report-pet-return-contacts');
        await returns.locator('summary').click();
        await expect(returns.locator('tbody tr')).toHaveCount(shots.length);
        assert(await returns.locator('.report-table-scroll').evaluate(element=>element.scrollWidth<=element.clientWidth+1),
          '回程接触表的内容须在当前视口内横向完整显示');
        for(const probe of probes){
          const row=returns.locator(`[data-return-bullet-instance="${probe.bulletInstanceId}"][data-return-time-ms="${probe.timeMs}"]`);
          await expect(row).toBeVisible();
          await expect(row).toContainText(petDefinition.pet.name);
        }
        const filters=[...(actual.effects.targetElements??[]),...(actual.effects.elementFilters??[])].filter(row=>
          row.kind==='bullet-element-recipient-filter'&&row.nativePetCastId===signature.nativePetCastId);
        const bullets=petDefinition.bulletGraph.bullets.filter(row=>shots.some(shot=>shot.bulletId===row.bulletId));
        const slotTarget=petDefinition.sourceTables.skillsub_logic.find(row=>row.skillId===signature.controlId)?.targetType;
        const mixedCamp=bullets.some(row=>{
          const filter=row.data.fields.bulletFilterType?.rawValue;
          return filter===5||filter===6||filter===0&&slotTarget===3;
        });
        if(mixedCamp){
          const enemyFilter=filters.find(row=>row.targetKind==='enemy');
          const friendlyDamage=filters.filter(row=>row.targetKind==='pet');
          assert(enemyFilter&&friendlyDamage.length===shots.length);
          assert(probes.some(probe=>probe.bulletInstanceId===enemyFilter.bulletInstanceId&&probe.timeMs>enemyFilter.timeMs));
          assert(!actual.effects.actorHealing.some(row=>row.nativePetHealingCastId===signature.nativePetCastId&&row.elementId===enemyFilter.elementId));
          const criticalBonus=signatureModifiers.filter(row=>row.modifiers.some(modifier=>modifier.attributeId===8&&modifier.valueRaw>0));
          assert(criticalBonus.some(row=>row.targetId===signature.actorId)&&
            criticalBonus.some(row=>row.targetId===signature.nativePetInstanceId));
          const filtered=report.getByTestId('cn-report-bullet-recipient-filters');
          await filtered.locator('summary').click();
          assert(await filtered.locator('.report-table-scroll').evaluate(element=>element.scrollWidth<=element.clientWidth+1),
            '接收条件表的内容须在当前视口内横向完整显示');
          await expect(filtered.locator('summary')).toContainText('接收条件未满足');
          await expect(filtered.locator(`[data-filtered-element-id="${enemyFilter.elementId}"][data-filtered-target-kind="enemy"]`))
            .toContainText('敌方目标');
        }else{
          assert.deepEqual(filters,[]);
          assert(signatureModifiers.some(row=>row.targetKind==='enemy'&&row.modifiers.some(modifier=>modifier.attributeId===1&&modifier.valueRaw<0)));
        }
        returningContact={probes:probes.map(({timeMs,bulletInstanceId})=>({timeMs,bulletInstanceId})),recipientFilters:filters,
          damage:hits.reduce((sum,row)=>sum+row.delta,0),modifiers:signatureModifiers.map(({targetId,effectName})=>({targetId,effectName}))};
      }
      let sourceSpatialProof;
      if(spatialProofMode){
        const petInstanceId=signature.nativePetInstanceId;
        if(spatialProofMode==='rotation-reset'){
          const reset=actual.bulletRotationResets.find(row=>row.nativePetInstanceId===petInstanceId&&row.rotationEuler.x===-90);
          const child=reset&&actual.bulletPoses.find(row=>row.emitterOwner?.bulletInstanceId===reset.bulletInstanceId&&row.timeMs>=reset.timeMs);
          assert(reset&&child&&reset.direction.y>0.99999,'reset must commit its new heading before the child fires');
          sourceSpatialProof={mode:spatialProofMode,resetAtMs:reset.timeMs,childAtMs:child.timeMs,childBulletId:child.bulletId};
        }else{
          const event=actual.bulletSpatialConditions.find(row=>row.nativePetInstanceId===petInstanceId&&row.passed&&
            (spatialProofMode==='terrain-ray'?row.policy==='source-fixed-terrain-ray-reference'&&row.terrainDistance<=1:
              row.type===2&&row.value>=30));
          assert(event,'the actual report must contain the sourced spatial branch');
          sourceSpatialProof={mode:spatialProofMode,timeMs:event.timeMs,branchIndex:event.branchIndex,
            distance:event.terrainDistance??event.value};
        }
      }
      if(verifyPetCatalogue)assert(hits.length>0||heals.some(row=>row.actorId===signature?.actorId)||
        petRecovery.length>0||heroRecovery.length>0||signatureModifiers.length>0||signatureControls.length>0||signatureShields.length>0||
        verifyPetCampPending&&unboundContacts.length>0||terrainDeployment?.resolved);
      else assert.equal(hits.length,3);
      let ordinary;
      if(verifyPetBatch){
        const ordinaryStarts=actual.nativePets.receipts.filter(row=>row.kind==='native-pet-skill-start'&&row.nativePetResponseId);
        const ordinaryHits=actual.deltas.filter(row=>row.trackKey==='enemyHpDamage'&&row.sourceIdentity?.nativePetResponseId);
        assert(ordinaryStarts.length&&ordinaryHits.length);
        assert(ordinaryStarts.every(row=>row.slot<200&&row.spCost===0&&row.skillLevel===1));
        ordinary={starts:ordinaryStarts.length,hits:ordinaryHits.length,ai:ordinaryStarts.some(row=>row.nativePetAi)};
        await expect(followups.first()).toBeAttached();
      }else if(verifyPetOrdinary){
        const births=actual.nativePets.projectiles;
        const ordinaryHits=actual.deltas.filter(row=>row.trackKey==='enemyHpDamage'&&row.sourceIdentity?.nativePetBulletInstanceId);
        const ordinaryStarts=actual.nativePets.receipts.filter(row=>row.kind==='native-pet-skill-start'&&row.slot===1);
        assert(births.length>0&&ordinaryHits.length>0&&ordinaryHits.every(hit=>
          births.some(birth=>birth.nativePetBulletInstanceId===hit.sourceIdentity.nativePetBulletInstanceId)));
        if(!verifyPetCatalogue)assert(births.length>=2&&births.length===ordinaryHits.length);
        assert(ordinaryStarts.every(row=>row.skillLevel===1&&row.spCost===0));
        assert(ordinaryHits.every(row=>row.timeMs>row.sourceIdentity.projectileOriginTimeMs&&row.timeMs<commandAt&&row.delta>0));
        ordinary={births:births.map(row=>row.timeMs),hits:ordinaryHits.map(row=>row.timeMs),damage:ordinaryHits.map(row=>row.delta)};
      }
      assert.deepEqual(errors,[]);
      const companionSources=new Set(petDefinition.objects.map(object=>object.key??`${object.source.assetPath}|${object.source.localId}`));
      const targetProperties=(actual.effects.targetElements??[]).filter(row=>row.kind==='target-property-apply'&&companionSources.has(row.sourceKey))
        .map(({elementId,attributeId,valueRaw,timeMs})=>({elementId,attributeId,valueRaw,timeMs}));
      let afterDamage,blockedProperty;
      if(verifyPetAfterDamage){
        const triggers=actual.effects.layers.filter(row=>row.nativePetCastId===signature.nativePetCastId&&row.nativePetDamage&&row.passed);
        const gains=signatureModifiers.filter(row=>row.targetId===signature.nativePetInstanceId&&row.modifiers.some(x=>x.attributeId===1&&x.valueRaw>0));
        assert(triggers.length>1&&gains.length===triggers.length);
        assert(triggers.every(row=>hits.some(hit=>hit.hitKey===row.causedByHitKey&&hit.timeMs===row.timeMs&&
          hit.sourceIdentity.elementConfigId===row.eventElementId)));
        assert(gains.every(row=>triggers.some(trigger=>trigger.timeMs===row.timeMs)));
        afterDamage={triggerTimes:triggers.map(row=>row.timeMs),firstHitKey:triggers[0].causedByHitKey,
          firstHitElementId:triggers[0].eventElementId,recipient:gains[0].targetId};
      }
      if(verifyPetTargetBlock){
        const rows=actual.effects.targetElements;
        const applied=rows.find(row=>row.kind==='target-property-apply'&&companionSources.has(row.sourceKey)&&row.levelBinding?.overrideRowIds?.length);
        const rejected=rows.filter(row=>row.kind==='target-property-blocked-existing'&&row.elementId===applied?.elementId);
        const expired=rows.find(row=>row.kind==='target-element-remove'&&row.elementId===applied?.elementId&&row.reason==='source-lifetime');
        assert(applied?.valueRaw&&rejected.length&&expired?.timeMs===applied.lifetime.expiresAtMs);
        assert(rejected.every(row=>row.timeMs>=applied.timeMs&&row.timeMs<=expired.timeMs));
        blockedProperty={elementId:applied.elementId,level:applied.levelBinding.effectiveLevel,amount:applied.valueRaw,
          appliedAt:applied.timeMs,rejectedCount:rejected.length,expiredAt:expired.timeMs};
      }
      let banishWindow;
      if(verifyPetBanish){
        const events=actual.nativePets.banishEvents?.filter(row=>row.nativePetCastId===signature.nativePetCastId);
        assert.equal(events?.length,2);
        const [apply,release]=events;
        assert.equal(apply.canBeCollided,false);
        assert.equal(release.canBeCollided,true);
        assert(apply.timeMs<release.timeMs&&apply.elementId===release.elementId);
        const list=pets.getByTestId('cn-report-pet-banish');
        await expect(list.locator(`[data-pet-selectable="false"][data-time-ms="${apply.timeMs}"]`)).toBeVisible();
        await expect(list.locator(`[data-pet-selectable="true"][data-time-ms="${release.timeMs}"]`)).toBeVisible();
        banishWindow={elementId:apply.elementId,startMs:apply.timeMs,endMs:release.timeMs};
      }
      const sample={width,entry,source:actual.identity,petId:selectedPetId,selectablePetCount,actions:arranged,savedRestored:true,starts,hitTimes:hits.map(row=>row.timeMs),
        ...(banishWindow?{banishWindow}:{}),
        ...(summonedItem?{summonedItem}:{}),
        ...(targetAcquisition?{targetAcquisition}:{}),
        ...(afterDamage?{afterDamage}:{}),...(blockedProperty?{blockedProperty}:{}),
        ...(verifyPetCampPending?{unboundContacts}:{}),
        ...(friendlyContacts?{friendlyContacts}:{}),
        ...(sweptAlly?{sweptAlly}:{}),
        ...(terrainDeployment?{terrainDeployment}:{}),
        ...(bulletPack?{bulletPack}:{}),
        ...(targetHealthHit?{targetHealthHit}:{}),
        ...(groundedSector?{groundedSector}:{}),
        ...(petTypeImmunity?{petTypeImmunity}:{}),
        ...(triggeredCast?{triggeredCast}:{}),
        ...(targetTimer?{targetTimer}:{}),...(formTimer?{formTimer}:{}),...(timedSignature?{timedSignature}:{}),
        ...(frozenControl?{frozenControl}:{}),
        ...(sphereCollision?{sphereCollision}:{}),
        ...(returningContact?{returningContact}:{}),
        ...(sourceSpatialProof?{sourceSpatialProof}:{}),
        ...(lockPoint?{lockPoint}:{}),...(linked?{linked}:{}),...(spatialStops?{spatialStops}:{}),...(ballistics?{ballistics}:{}),
        ...(nativeRange?{nativeRange}:{}),
        ...(ownRestore?{ownRestore}:{}),
        ...(heals.length?{healing:heals.map(row=>({actorId:row.actorId,elementId:row.elementId,timeMs:row.timeMs,appliedHealing:row.appliedHealing}))}:{}),
        ...(verifyPetDot?{periodicDamage:dotHits.map(row=>({timeMs:row.timeMs,damage:row.delta,elementId:row.sourceIdentity.elementConfigId,
          snapshotTimeMs:row.sourceIdentity.sourceTimeTrigger.dotSnapshot.timeMs}))}:{}),
        ...(verifyPetHealTimer?{periodicHealing:periodicHeals.map(row=>({actorId:row.actorId,timeMs:row.timeMs,
          generated:row.generated,appliedHealing:row.appliedHealing}))}:{}),
        ...(targetProperties.length?{targetProperties}:{}),
        ...(signatureModifiers.length?{signatureModifiers}:{}),
        ...(signatureControls.length?{signatureControls}:{}),
        ...(signatureShields.length?{signatureShields}:{}),
        ...(verifyPetElemental?{elementalChecks:elementalChecks.map(row=>({elementId:row.elementId,timeMs:row.timeMs,...row.elementalCondition}))}:{}),
        ...(hpChecks.length?{hpChecks}:{}),
        ...(verifyPetForms?{alternate:alternate.map(({slot,formIndex,playerSkillId,timeMs})=>({slot,formIndex,playerSkillId,timeMs}))}:{}),
        ...(verifyPetResource?{recovery:{pet:petRecovery.reduce((sum,row)=>sum+row.applied,0),hero:heroRecovery.reduce((sum,row)=>sum+row.delta,0)}}:{}),
        totals:actual.totals,pendingDamage:actual.pendingDamageActions.length,browserErrors:errors,...(ordinary?{ordinary}:{}),
        ...(ordinaryAtObservation.length?{ordinaryAtObservation}:{}),
        ...(verifyPetTimeline?{pairedOccupancy,overlap,multiMove,liveConflict:true}:{})};
      await page.screenshot({path:resolve(results,`${receiptPrefix}${petReceiptName}-${width}.png`)});
      await writeFile(resolve(results,`${receiptPrefix}${petReceiptName}-${width}.json`),JSON.stringify(sample,null,2)+'\n');
      console.log(JSON.stringify(sample));
    }
    if(verifyRoleTimers){
      step='configure the Aeniss party and its starting energy';
      await report.getByRole('button',{name:/关闭.*报告/}).click();
      await clearAxis();
      const owner=112002,han=101003;
      await page.getByTestId('workbench-cn-character').selectOption(`hero:${owner}`);
      await page.getByTestId('workbench-cn-character-1').selectOption(`hero:${han}`);
      await page.getByTestId('cn-team-initial-actor').selectOption(String(owner));
      await page.getByTestId('workbench-timeline-duration-select').selectOption('30000');
      await page.getByTestId('workbench-timeline-zoom-input').fill('0.5');
      const energy=page.getByTestId('cn-reference-energy');
      await choose(han);
      await energy.fill('0');
      await energy.press('Tab');
      await choose(owner);
      await energy.fill('100');
      await energy.press('Tab');
      step='drag the burst, switch away and restore the axis';
      await drag(11200213,1000,owner);
      await switchAt(han,7000);
      const arranged=await readActions();
      assert.equal(arranged.length,2);
      await page.getByTestId('workbench-save-draft').click();
      await page.reload();
      await ready();
      assert.deepEqual(await readActions(),arranged);
      await choose(han);
      await expect(energy).toHaveValue('0');
      await choose(owner);
      await expect(energy).toHaveValue('100');
      step='check the original report for both periodic energy recipients';
      await page.getByTestId('cn-planning-calculate').click();
      const sp=report.getByTestId('cn-report-own-sp');
      await expect(sp).toBeVisible({timeout:90000});
      await sp.getByText('技能额外回能条件',{exact:true}).click();
      await expect(sp.getByRole('row').filter({hasText:'周期回能'})).toHaveCount(20);
      const actual=await page.evaluate(()=>window.publicBetaSmokeReport);
      assert.equal(actual.identity.dataBuild,'3217420');
      assert.deepEqual(actual.pendingDamageActions,[]);
      const entries=actual.effects.ownSpRecovery.filter(row=>row.elementId===112002001&&row.timeTrigger?.elementId===112002107);
      for(const id of [owner,han]){
        const received=entries.filter(row=>row.actorId===`actor-${id}`);
        assert.equal(received.length,10);
        assert(received.every(row=>row.executorActorId===row.actorId&&row.sourceActorId===`actor-${owner}`&&row.delta===1));
        assert(received.some(row=>row.timeMs>7000));
      }
      assert.deepEqual(errors,[]);
      const sample={width,source:actual.identity,actions:arranged,savedRestored:true,energyEntries:entries.length,
        firstAtMs:entries[0].timeMs,lastAtMs:entries.at(-1).timeMs,totals:actual.totals,pendingDamage:0,browserErrors:errors};
      await page.screenshot({path:resolve(results,`${receiptPrefix}role-timers-${width}.png`)});
      await writeFile(resolve(results,`${receiptPrefix}role-timers-${width}.json`),JSON.stringify(sample,null,2)+'\n');
      console.log(JSON.stringify(sample));
    }
    if(verifyDamageBuffs){
      step='configure Luluka and Nono in the original workbench';
      await report.getByRole('button',{name:/关闭.*报告/}).click();
      await clearAxis();
      const luluka=108002,nono=199003;
      await page.getByTestId('workbench-cn-character').selectOption(`hero:${luluka}`);
      await page.getByTestId('workbench-cn-character-1').selectOption(`hero:${nono}`);
      await page.getByTestId('cn-team-initial-actor').selectOption(String(luluka));
      await page.getByTestId('workbench-timeline-duration-select').selectOption('30000');
      await page.getByTestId('workbench-timeline-zoom-input').fill('0.5');
      await choose(luluka);
      await page.getByTestId('cn-use-cultivation').uncheck();
      const baseHp=page.getByTestId('cn-reference-actor-hp');
      await baseHp.fill('10000');
      await baseHp.press('Tab');
      step='drag Luluka and Nono skills and restore the party';
      await drag(10800212,1000,luluka);
      await switchAt(nono,5000);
      await choose(nono);
      const energy=page.getByTestId('cn-reference-energy');
      await energy.fill('100');
      await energy.press('Tab');
      await drag(19900313,9000,nono);
      const arranged=await readActions();
      assert.equal(arranged.length,3);
      await page.getByTestId('workbench-save-draft').click();
      await page.reload();
      await ready();
      assert.deepEqual(await readActions(),arranged);
      await choose(nono);
      await expect(energy).toHaveValue('100');
      step='verify party critical rate and filtered self damage in the real report';
      await page.getByTestId('cn-planning-calculate').click();
      const immunity=report.getByTestId('cn-report-action-immunity');
      await expect(immunity).toBeVisible({timeout:90000});
      for(const id of [199003423,199003424]){
        await expect(immunity.locator(`tr[data-native-element-id="${id}"]`)).toContainText('拦截自身伤害');
      }
      const properties=report.getByTestId('cn-report-native-property-layers');
      await expect(properties.locator('tr[data-native-element-id="108002158"]').first()).toContainText('16.25');
      const actual=await page.evaluate(()=>window.publicBetaSmokeReport);
      assert.equal(actual.identity.dataBuild,'3217420');
      assert.deepEqual(actual.pendingDamageActions,[]);
      const critical=actual.effects.layers.filter(row=>row.elementId===108002158&&row.kind==='native-property-layer-injection'&&row.applied);
      const blocked=actual.effects.layers.filter(row=>[199003423,199003424].includes(row.elementId)&&row.kind==='native-timed-element-filtered');
      assert(critical.every(row=>row.valueRaw===1625));
      assert.deepEqual([...new Set(critical.map(row=>row.targetEntityId))].sort(),[`actor-${luluka}`,`actor-${nono}`].sort());
      assert.equal(blocked.length,2);
      assert(blocked.every(row=>row.filteredByElementId===700001&&row.targetEntityId===`actor-${nono}`));
      assert.deepEqual(errors,[]);
      const sample={width,source:actual.identity,actions:arranged,savedRestored:true,
        critical:critical.map(row=>({targetId:row.targetEntityId,valueRaw:row.valueRaw,timeMs:row.timeMs})),
        filtered:blocked.map(row=>({elementId:row.elementId,timeMs:row.timeMs,targetId:row.targetEntityId,by:row.filteredByElementId})),
        totals:actual.totals,pendingDamage:actual.pendingDamageActions.length,browserErrors:errors};
      await immunity.locator('tr[data-native-element-id="199003423"]').scrollIntoViewIfNeeded();
      await page.screenshot({path:resolve(results,`${receiptPrefix}damage-buffs-${width}.png`)});
      await writeFile(resolve(results,`${receiptPrefix}damage-buffs-${width}.json`),JSON.stringify(sample,null,2)+'\n');
      console.log(JSON.stringify(sample));
    }
    if(verifyOwnerSp){
      step='configure the original workbench for Starborn recovery';
      await report.getByRole('button',{name:/关闭.*报告/}).click();
      await clearAxis();
      const falan=111001,owner=199001;
      await page.getByTestId('workbench-cn-character').selectOption(`hero:${falan}`);
      await page.getByTestId('workbench-cn-character-1').selectOption(`hero:${owner}`);
      await page.getByTestId('cn-team-initial-actor').selectOption(String(falan));
      await page.getByTestId('workbench-timeline-duration-select').selectOption('30000');
      await page.getByTestId('workbench-timeline-zoom-input').fill('0.5');
      await choose(owner);
      await page.getByTestId('cn-use-cultivation').check();
      await page.getByTestId('cn-grade').selectOption('1');
      const energy=page.getByTestId('cn-reference-energy');
      await energy.fill('0');
      await energy.press('Tab');
      step='drag two skills, switch and restore the edited party';
      await choose(falan);
      await drag(11100112,1000,falan);
      await switchAt(owner,5000);
      await choose(owner);
      await drag(19900112,8000,owner);
      const ownerActions=await readActions();
      assert.equal(ownerActions.length,3);
      await page.getByTestId('workbench-save-draft').click();
      await page.reload();
      await ready();
      assert.deepEqual(await readActions(),ownerActions);
      await choose(owner);
      await expect(page.getByTestId('cn-grade')).toHaveValue('1');
      await expect(energy).toHaveValue('0');
      step='verify the shared mark and recovery in the generated report';
      await page.getByTestId('cn-planning-calculate').click();
      const tuning=report.getByTestId('cn-report-special-stacks');
      await expect(tuning).toBeVisible({timeout:90000});
      await expect(tuning.getByRole('cell',{name:'风 +1（上限5层）',exact:true})).toBeVisible();
      const sp=report.getByTestId('cn-report-own-sp');
      await sp.getByText('技能额外回能条件',{exact:true}).click();
      const displayed=sp.getByRole('row').filter({hasText:'星临者'});
      assert(await displayed.count()>=9);
      await expect(displayed.first()).toBeVisible();
      const actual=await page.evaluate(()=>window.publicBetaSmokeReport);
      assert.equal(actual.identity.dataBuild,'3217420');
      assert.deepEqual(actual.pendingDamageActions,[]);
      const calls=actual.effects.ownSpRecovery.filter(row=>row.elementId===199001262&&row.admitted);
      assert.equal(calls.length,9);
      assert(calls.every(row=>row.executorActorId===`actor-${owner}`&&row.delta>1));
      const inherit=actual.effects.wind.find(row=>row.sourceSpecialElementId===199001260);
      assert(inherit&&inherit.after===inherit.before+1);
      assert.deepEqual(errors,[]);
      const sample={width,source:actual.identity,actions:ownerActions,savedRestored:true,
        granted:calls.reduce((total,row)=>total+row.delta,0),receipts:calls.length,windBefore:inherit.before,windAfter:inherit.after,
        totals:actual.totals,pendingDamage:actual.pendingDamageActions.length,browserErrors:errors};
      await page.screenshot({path:resolve(results,`${receiptPrefix}owner-sp-${width}.png`)});
      await writeFile(resolve(results,`${receiptPrefix}owner-sp-${width}.json`),JSON.stringify(sample,null,2)+'\n');
      console.log(JSON.stringify(sample));
    }
    if(verifyEnemyPresets){
      inspectionPage=page;
      step='select the tutorial enemy by name and run the existing axis';
      const closeReport=()=>report.getByRole('button',{name:/关闭.*报告/}).click();
      const hp=page.getByTestId('cn-reference-hp'),defense=page.getByTestId('cn-reference-defense');
      const enemy=page.getByTestId('cn-target-enemy'),pack=page.getByTestId('cn-target-enemy-pack');
      const level=page.getByTestId('cn-target-enemy-level'),filter=page.getByTestId('cn-target-enemy-filter');
      const presetReport=report.getByTestId('cn-report-target-enemy');
      const checkPanel=async (hpValue,defenseValue,weaknessValue)=>{
        await expect(hp).toHaveValue(String(hpValue));
        await expect(defense).toHaveValue(String(defenseValue));
        await expect(toughness).toHaveValue(String(weaknessValue));
      };
      const calculate=async id=>{
        await page.getByTestId('cn-planning-calculate').click();
        await expect(presetReport).toHaveAttribute('data-enemy-id',String(id),{timeout:reportTimeout});
        const calculated=await page.evaluate(()=>window.publicBetaSmokeReport);
        assert.equal(calculated.identity.dataBuild,'3217420');
        assert.deepEqual(calculated.pendingDamageActions,[]);
        const firstHit=calculated.snapshots.find(row=>row.trackKey==='enemyHpDamage');
        assert.equal(firstHit?.before.enemyHp.currentValue,calculated.targetEnemyPreset.stats.maxHp);
        assert.equal(calculated.targetWeakBreak.maximumPoint,calculated.targetEnemyPreset.stats.targetToughness);
        assert.equal(calculated.targetWeakBreak.jointStrike.target.enemyId,id);
        assert(calculated.appliedTotals.enemyHpDamage>0);
        return calculated;
      };
      await closeReport();
      await defense.fill('328');
      await filter.fill('角斗蜥');
      await expect(enemy.locator('option[value="311004"]')).toContainText('角斗蜥');
      await expect(enemy.locator('option[value="400069"]')).toContainText('角斗蜥');
      await enemy.selectOption('311004');
      await expect(pack).toHaveValue('311004');
      await expect(level).toHaveValue('50');
      await checkPanel(66169,750,10714);
      await expect(defense).toBeDisabled();
      const tutorial=await calculate(311004);
      assert(tutorial.totals.enemyHpDamage<settled.totals.enemyHpDamage);

      step='change to the elite configuration and restore the same axis';
      await closeReport();
      await enemy.selectOption('400069');
      await pack.selectOption('6');
      await level.selectOption('80');
      await checkPanel(165419,1035,16286);
      await page.getByTestId('workbench-save-draft').click();
      await page.reload();
      await ready();
      assert.deepEqual(await readActions(),arranged);
      await expect(enemy).toHaveValue('400069');
      await expect(pack).toHaveValue('6');
      await expect(level).toHaveValue('80');
      await checkPanel(165419,1035,16286);
      const elite=await calculate(400069);
      assert.equal(elite.targetEnemyPreset.growthTemplateId,3010080);
      assert.equal(elite.targetEnemyPreset.phaseCount,2);
      assert(elite.totals.enemyHpDamage<tutorial.totals.enemyHpDamage);
      await expect(presetReport).toContainText('首段生命');
      await presetReport.scrollIntoViewIfNeeded();
      await page.screenshot({path:resolve(results,`${receiptPrefix}enemy-config-${width}.png`)});

      step='restore the editable target and its previous defense';
      await closeReport();
      await enemy.selectOption('');
      await expect(defense).toBeEnabled();
      await expect(defense).toHaveValue('328');
      await expect(jointStrikeTarget).toBeVisible();
      await ready();
      let teamDamage;
      if(width>=1000){
        step='verify both actors use the chosen enemy through a real switch';
        await enemy.selectOption('400069');
        await pack.selectOption('6');
        await level.selectOption('80');
        await page.getByTestId('workbench-cn-character-1').selectOption('hero:101003');
        await ready();
        await switchAt(101003,18000);
        await choose(101003);
        await expect(enemy).toHaveValue('400069');
        await checkPanel(165419,1035,16286);
        await drag(10100312,22000,101003);
        const team=await calculate(400069);
        const byActor=id=>team.deltas.filter(row=>row.trackKey==='enemyHpDamage'&&row.actorId===id)
          .reduce((sum,row)=>sum+row.delta,0);
        teamDamage=[byActor('actor-101010'),byActor('actor-101003')];
        assert(teamDamage.every(value=>value>0));
      }
      assert.deepEqual(errors,[]);
      const record={width,entry,source:elite.identity,savedRestored:true,manualTargetRestored:true,
        actions:arranged,manualDamage:settled.totals.enemyHpDamage,
        presets:[tutorial,elite].map(result=>({source:result.targetEnemyPreset,applied:result.appliedTotals})),
        ...(teamDamage?{teamDamage}:{}),
        oldDraftRestoredWithBuild:'2451868'};
      await writeFile(resolve(results,`${receiptPrefix}enemy-config-${width}.json`),JSON.stringify(record,null,2)+'\n');
      console.log(JSON.stringify(record));
    }
    if(verifyLocalCooldown){
      step='equip both static cooldown properties';
      await report.getByRole('button',{name:/关闭.*报告/}).click();
      await clearAxis();
      await choose(101010);
      await page.getByTestId('workbench-timeline-duration-select').selectOption('60000');
      await page.getByTestId('workbench-timeline-zoom-input').fill('0.5');
      await page.getByTestId('cn-use-cultivation').check();
      await page.getByTestId('cn-use-loadout').check();
      const gear=page.getByTestId('cn-planning-loadout').locator('details.native-equipment');
      const ring=gear.getByLabel('戒指装备',{exact:true}),level=gear.getByLabel('戒指强化',{exact:true});
      const quality=gear.getByLabel('戒指品质',{exact:true}),grade=gear.getByLabel('戒指品阶',{exact:true});
      await gear.locator('summary').click();
      await ring.selectOption('1466411');
      await level.selectOption('15');
      await quality.selectOption('5');
      await grade.selectOption('6');
      await expect(gear).toContainText('星鸣技冷却缩减');
      await gear.locator('summary').click();
      step='drag two Starcalls with cooldown gear and restore draft';
      await drag(10101012,1000);
      await drag(10101012,18000);
      const equippedAxis=await readActions();
      assert.deepEqual(equippedAxis.map(row=>row.startMs),[1000,18000]);
      await page.getByTestId('workbench-save-draft').click();
      await page.reload();
      await ready();
      assert.deepEqual(await readActions(),equippedAxis);
      if(!await gear.evaluate(el=>el.open))await gear.locator('summary').click();
      await expect(ring).toHaveValue('1466411');
      await expect(level).toHaveValue('15');
      await expect(quality).toHaveValue('5');
      await expect(grade).toHaveValue('6');
      step='read the local cooldown scope and second hit';
      await page.getByTestId('cn-planning-calculate').click();
      const notice=report.getByTestId('cn-report-loadout-cooldown-reference');
      await expect(notice).toContainText('无服务端冷却回写',{timeout:90000});
      const actual=await page.evaluate(()=>window.publicBetaSmokeReport);
      assert.equal(actual.identity.dataBuild,'3217420');
      const panel=actual.cultivationAttributes.find(row=>row.actorId==='actor-101010')?.loadout;
      assert(panel?.complete);
      assert.equal(panel.localCooldownReference?.staticEquipmentAffectsPeriod,false);
      const rawAttributes=panel.equipment.attributes.filter(row=>[115,118].includes(row.id));
      assert.deepEqual(rawAttributes, [{id:115,value:1000},{id:118,value:250}]);
      const readiness=actual.cooldownReadiness.find(row=>row.actorId==='actor-101010'&&row.skillId===10101012);
      assert.equal(readiness?.nextReadyAtMs,34020);
      assert.equal(readiness.localCooldownReference?.serverWriteback,false);
      const secondDamage=actual.deltas.filter(row=>row.actionId===equippedAxis[1].id&&row.trackKey==='enemyHpDamage')
        .reduce((total,row)=>total+row.delta,0);
      assert(secondDamage>0,'second Starcall did not damage the boss');
      assert.deepEqual(actual.pendingDamageActions,[]);
      assert.deepEqual(errors,[]);
      const record={width,entry,source:actual.identity,savedRestored:true,equipment:panel.equipment.items[0].selection,
        actions:equippedAxis,rawAttributes,scope:await notice.textContent(),nextReadyAtMs:readiness.nextReadyAtMs,secondDamage,browserErrors:errors};
      await notice.scrollIntoViewIfNeeded();
      await page.screenshot({path:resolve(results,`${receiptPrefix}local-cooldown-loadout-${width}.png`)});
      await writeFile(resolve(results,`${receiptPrefix}local-cooldown-loadout-${width}.json`),JSON.stringify(record,null,2)+'\n');
      console.log(JSON.stringify(record));
    }
    if(verifyLoadouts){
      step='equip the public-beta party';
      await report.getByRole('button',{name:/关闭.*报告/}).click();
      await clearAxis();
      const maple=199008,misa=107002,han=101003;
      const party=[maple,misa,han];
      for(const [index,character] of party.entries()){
        const slot=index===0?'workbench-cn-character':`workbench-cn-character-${index}`;
        await page.getByTestId(slot).selectOption(`hero:${character}`);
      }
      await page.getByTestId('cn-team-initial-actor').selectOption(String(maple));
      await page.getByTestId('workbench-timeline-duration-select').selectOption('60000');
      await page.getByTestId('workbench-timeline-zoom-input').fill('0.5');
      await choose(maple);
      await page.getByTestId('cn-use-cultivation').check();
      await page.getByTestId('cn-use-loadout').check();
      const loadout=page.getByTestId('cn-planning-loadout');
      const soul=loadout.getByTestId('cn-soulessence');
      const gear=loadout.locator('details.native-equipment');
      const pieces=[['上装','1466711'],['下装','1466811'],['耳饰','1466911'],['戒指','1467111']];
      const equipment=slot=>gear.getByLabel(`${slot}装备`,{exact:true});
      await soul.selectOption('10200');
      await gear.locator('summary').click();
      for(const [slot,id] of pieces)await equipment(slot).selectOption(id);
      await expect(loadout).toContainText('复奏之章 4 件套：触发效果已接入');
      await gear.locator('summary').click();
      step='drag equipped actions and switch twice';
      await drag(19900812,4000,maple);
      await switchAt(misa,14000);
      await choose(misa);
      await drag(10700212,18000,misa);
      await switchAt(han,27000);
      await choose(han);
      await drag(10100312,35000,han);
      const equippedAxis=await readActions();
      assert.deepEqual(equippedAxis.map(row=>row.startMs).sort((a,b)=>a-b),[4000,14000,18000,27000,35000]);
      step='save and restore equipped party';
      await page.getByTestId('workbench-save-draft').click();
      await page.reload();
      await ready();
      assert.deepEqual(await readActions(),equippedAxis);
      await choose(maple);
      await expect(soul).toHaveValue('10200');
      if(!await gear.evaluate(el=>el.open))await gear.locator('summary').click();
      for(const [slot,id] of pieces)await expect(equipment(slot)).toHaveValue(id);
      step='verify equipped effects on all actual recipients';
      await page.getByTestId('cn-planning-calculate').click();
      const effects=report.getByTestId('cn-report-loadout-effects');
      await expect(effects).toBeVisible({timeout:90000});
      const actual=await page.evaluate(()=>window.publicBetaSmokeReport);
      assert.equal(actual.identity.dataBuild,'3217420');
      assert.deepEqual(actual.pendingDamageActions,[]);
      assert.deepEqual(actual.teamSwitches.requests.map(({timeMs,accepted})=>[timeMs,accepted]),[[14000,true],[27000,true]]);
      const equippedActor=actual.cultivationAttributes.find(row=>row.actorId===`actor-${maple}`);
      assert(equippedActor?.loadout?.complete);
      const lifecycles=[];
      for(const [name,skillId,expiry] of [['未来之星',1900960,19000],['复奏之章',19998225,34000]]){
        for(const character of party){
          const targetId=`actor-${character}`;
          await expect(effects.locator(`tr[data-target-actor-id="${targetId}"]`).filter({hasText:name}).first()).toBeVisible();
          const rows=actual.effects.loadoutLifecycle.filter(row=>row.targetId===targetId&&row.sourceIdentity.skillId===skillId);
          assert.deepEqual(rows.map(row=>[row.type,row.timeMs,row.stackAfter]),[
            ['EFFECT_APPLIED',4000,1],['EFFECT_EXPIRED',expiry,0],
          ]);
          lifecycles.push({name,skillId,targetId,appliedAtMs:rows[0].timeMs,expiredAtMs:rows[1].timeMs});
        }
      }
      assert.deepEqual(errors,[]);
      const sample={width,source:actual.identity,actions:equippedAxis,savedRestored:true,totals:actual.totals,lifecycles,
        pendingDamage:actual.pendingDamageActions.length,browserErrors:errors};
      await page.screenshot({path:resolve(results,`${receiptPrefix}current-loadouts-${width}.png`)});
      await writeFile(resolve(results,`${receiptPrefix}current-loadouts-${width}.json`),JSON.stringify(sample,null,2)+'\n');
      console.log(JSON.stringify(sample));
    }
    if(verifyDealBreak){
      step='equip Falanta and select the break reference';
      await report.getByRole('button',{name:/关闭.*报告/}).click();
      await clearAxis();
      const falan=111001,han=101003;
      await page.getByTestId('workbench-cn-character').selectOption(`hero:${falan}`);
      await page.getByTestId('workbench-cn-character-1').selectOption(`hero:${han}`);
      await page.getByTestId('cn-team-initial-actor').selectOption(String(falan));
      await page.getByTestId('workbench-timeline-duration-select').selectOption('60000');
      await page.getByTestId('workbench-timeline-zoom-input').fill('0.5');
      await choose(falan);
      await page.getByTestId('cn-use-cultivation').check();
      await page.getByTestId('cn-use-loadout').check();
      const loadout=page.getByTestId('cn-planning-loadout');
      const soul=loadout.getByTestId('cn-soulessence'),grade=loadout.getByTestId('cn-soulessence-grade');
      await soul.selectOption('10238');
      await grade.selectOption('4');
      const toughness=page.getByTestId('cn-reference-toughness');
      await toughness.fill('1');
      await toughness.press('Tab');
      await expect(status).toHaveAttribute('data-status','idle');
      step='drag and save a real break action';
      await drag(11100112,4000,falan);
      const arranged=await readActions();
      assert.deepEqual(arranged.map(row=>row.startMs),[4000]);
      await page.getByTestId('workbench-save-draft').click();
      await page.reload();
      await ready();
      assert.deepEqual(await readActions(),arranged);
      await choose(falan);
      await expect(soul).toHaveValue('10238');
      await expect(grade).toHaveValue('4');
      await expect(toughness).toHaveValue('1');
      step='verify actual break and both recipients in the report';
      await page.getByTestId('cn-planning-calculate').click();
      const effects=report.getByTestId('cn-report-loadout-effects');
      await expect(effects).toBeVisible({timeout:90000});
      const actual=await page.evaluate(()=>window.publicBetaSmokeReport);
      assert.equal(actual.identity.dataBuild,'3217420');
      assert.deepEqual(actual.pendingDamageActions,[]);
      const transition=actual.targetWeakBreak.transitions[0];
      assert.equal(transition.attackerEntityId,`actor-${falan}`);
      const receipt=actual.effects.equipment.find(row=>row.skillId===1901060&&row.eventType===54&&row.passed);
      assert.equal(receipt?.hitKey??receipt?.nativeDamageChainEvent.hitKey,transition.causedByHitKey);
      const recipients=[];
      for(const character of [falan,han]){
        const id=`actor-${character}`;
        await expect(effects.locator(`tr[data-target-actor-id="${id}"]`).filter({hasText:'破坏大王'}).first()).toBeVisible();
        const rows=actual.effects.loadoutLifecycle.filter(row=>row.targetId===id&&row.sourceIdentity.elementConfigId===19010602);
        assert.deepEqual(rows.map(row=>[row.type,row.timeMs]),[
          ['EFFECT_APPLIED',transition.timeMs],['EFFECT_EXPIRED',transition.timeMs+24000],
        ]);
        recipients.push(id);
      }
      assert.deepEqual(errors,[]);
      const sample={width,source:actual.identity,actions:arranged,savedRestored:true,breakAtMs:transition.timeMs,
        hitKey:transition.causedByHitKey,recipients,totals:actual.totals,pendingDamage:actual.pendingDamageActions.length,browserErrors:errors};
      await page.screenshot({path:resolve(results,`${receiptPrefix}deal-break-${width}.png`)});
      await writeFile(resolve(results,`${receiptPrefix}deal-break-${width}.json`),JSON.stringify(sample,null,2)+'\n');
      console.log(JSON.stringify(sample));
    }
    if(verifyMarkWindow){
      step='equip 新生 on Misa';
      await report.getByRole('button',{name:/关闭.*报告/}).click();
      await clearAxis();
      const misa=107002,han=101003;
      await page.getByTestId('workbench-cn-character').selectOption(`hero:${misa}`);
      await page.getByTestId('workbench-cn-character-1').selectOption(`hero:${han}`);
      await page.getByTestId('cn-team-initial-actor').selectOption(String(misa));
      await page.getByTestId('workbench-timeline-duration-select').selectOption('60000');
      await page.getByTestId('workbench-timeline-zoom-input').fill('0.5');
      await choose(misa);
      await page.getByTestId('cn-use-cultivation').check();
      await page.getByTestId('cn-use-loadout').check();
      const loadout=page.getByTestId('cn-planning-loadout');
      const soul=loadout.getByTestId('cn-soulessence'),grade=loadout.getByTestId('cn-soulessence-grade');
      await soul.selectOption('10146');
      await grade.selectOption('4');
      const energy=page.getByTestId('cn-reference-energy');
      await energy.fill('100');
      await energy.press('Tab');
      step='drag a wood-mark skill and a legal heavy attack';
      const timePerPixelMs=await drag(10700213,0,misa);
      await drag(10700210,6600,misa);
      const arranged=await readActions();
      const [starAt,heavyAt]=arranged.map(row=>row.startMs).sort((a,b)=>a-b);
      assert.equal(arranged.length,2);
      assert(starAt>=0&&starAt<=Math.ceil(timePerPixelMs/20)*20,
        `Timeline start drop is ${starAt}ms from the origin, beyond one pixel (${timePerPixelMs}ms)`);
      assert.equal(heavyAt,6600);
      await page.getByTestId('workbench-save-draft').click();
      await page.reload();
      await ready();
      assert.deepEqual(await readActions(),arranged);
      await choose(misa);
      await expect(soul).toHaveValue('10146');
      await expect(grade).toHaveValue('4');
      await expect(energy).toHaveValue('100');
      step='verify actual mark acquisition and the team heavy-attack Buff';
      await page.getByTestId('cn-planning-calculate').click();
      const effects=report.getByTestId('cn-report-loadout-effects');
      await expect(effects).toBeVisible({timeout:90000});
      const actual=await page.evaluate(()=>window.publicBetaSmokeReport);
      assert.equal(actual.identity.dataBuild,'3217420');
      assert.deepEqual(actual.pendingDamageActions,[]);
      const receipts=actual.effects.equipment.filter(row=>row.skillId===1900420&&row.passed);
      const opened=receipts.filter(row=>row.nativeDamageChainEvent.phase==='after-get-open-window');
      assert(opened.some(row=>row.nativeDamageChainEvent.elementGet.elementId===550&&row.timeMs<6600));
      const triggered=receipts.filter(row=>row.nativeDamageChainEvent.phase==='before-skill-window');
      assert.deepEqual(triggered.map(row=>row.timeMs),[6600]);
      const recipients=[];
      for(const character of [misa,han]){
        const id=`actor-${character}`;
        await expect(effects.locator(`tr[data-target-actor-id="${id}"]`).filter({hasText:'新生'}).first()).toBeVisible();
        const row=actual.effects.loadoutLifecycle.find(row=>row.targetId===id&&row.type==='EFFECT_APPLIED'&&row.sourceIdentity.elementConfigId===19004203);
        assert.equal(row?.timeMs,6600);
        assert(row.modifiers.some(m=>m.attributeId===1&&Math.abs(m.valueRaw-3600)<.01));
        recipients.push(id);
      }
      assert.deepEqual(errors,[]);
      const sample={width,source:actual.identity,actions:arranged,savedRestored:true,timePerPixelMs,acquisitionMs:opened.map(row=>row.timeMs),
        triggeredAtMs:6600,recipients,totals:actual.totals,pendingDamage:actual.pendingDamageActions.length,browserErrors:errors};
      await page.screenshot({path:resolve(results,`${receiptPrefix}mark-window-${width}.png`)});
      await writeFile(resolve(results,`${receiptPrefix}mark-window-${width}.json`),JSON.stringify(sample,null,2)+'\n');
      console.log(JSON.stringify(sample));
    }
  } catch(error) {
    await inspectionPage.screenshot({path:resolve(results,`${receiptPrefix}failed-${width}.png`)}).catch(()=>{});
    if(traceWorker){
      const workers=await inspectionPage.evaluate(()=>window.publicBetaWorkerTrace?.slice(-40)).catch(()=>[]);
      await writeFile(resolve(results,`${receiptPrefix}worker-trace-${width}.json`),
        JSON.stringify({step,workers,dragTrace,networkErrors,browserErrors:errors},null,2)+'\n');
    }
    console.error(step,await inspectionPage.getByTestId('cn-timeline-status').textContent({timeout:1000}).catch(()=>''),
      await inspectionPage.evaluate(()=>window.publicBetaSmokeError).catch(()=>null),errors);
    throw error;
  }
} finally {
  await browser?.close();
  if(server&&server.exitCode==null&&server.signalCode==null){
    const closed=once(server,'exit');
    server.kill();
    await closed;
  }
}
