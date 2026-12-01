import { test, expect } from '@playwright/test';
import {writeFile} from 'node:fs/promises';

if(process.env.PROMILIA_DEBUG_APPEND){
  test.beforeEach(async({page})=>{
    await page.addInitScript(()=>{
      window.__appendTrace=[];
      const snapshot=(event,extra={})=>window.__appendTrace.push({at:performance.now(),event,...extra,
        status:document.querySelector('[data-testid="cn-timeline-status"]')?.textContent,
        queue:document.querySelector('[data-testid="cn-append-queue"]')?.textContent,
        field:document.querySelector('[data-testid="cn-planning-start-ms"]')?.value,
        disabled:document.querySelector('[data-testid="cn-planning-start-ms"]')?.disabled,
        actions:[...document.querySelectorAll('[data-testid="workbench-timeline-action"]')].map(e=>[e.dataset.actionId,e.dataset.startMs])});
      const Native=window.Worker;window.Worker=class extends Native{constructor(...args){super(...args);
        this.addEventListener('message',e=>snapshot('reply',{id:e.data.id,ok:e.data.ok,error:e.data.error}));}
        postMessage(data,...args){snapshot('post',{id:data.id,inputs:data.options?.actions.map(a=>[a.id,a.startMs,a.skillId])});return super.postMessage(data,...args);}};
      window.addEventListener('click',e=>{const skill=e.target.closest('[data-testid="workbench-skill-entry"]');if(skill){snapshot('click',{skill:skill.dataset.skillId});setTimeout(()=>snapshot('after-click'),0);}});
      window.addEventListener('change',e=>{if(e.target.matches('[data-testid="cn-planning-start-ms"]')){snapshot('change');setTimeout(()=>snapshot('after-change'),0);}});
    });
  });
  test.afterEach(async({page},info)=>{await writeFile(`work/cn-boss-release/smooth-drag/append-trace-${info.title.match(/(1440|390)$/)?.[1]}.json`,JSON.stringify(await page.evaluate(()=>window.__appendTrace),null,2));});
}

function observe(page){
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
  page.on('requestfailed',request=>errors.push(`${request.url()}: ${request.failure()?.errorText}`));
  page.on('response',response=>{if(response.status()>=400)errors.push(`${response.status()} ${response.url()}`);});
  return errors;
}
async function loadExample(page,id){
  const panel=page.getByTestId('cn-boss-release');
  if(!await panel.evaluate(el=>el.open))await panel.locator('summary').click();
  await page.getByTestId(`cn-boss-example-${id}`).click();
  await panel.locator('summary').click();
}
async function calculate(page,hp){
  await page.getByTestId('cn-planning-calculate').click();
  const report=page.getByTestId('cn-combat-report');
  await expect(report).toBeVisible({timeout:30000});
  await expect(report).toContainText('固定 Boss 不攻击');
  const cursor=report.getByRole('slider',{name:'选择结算事件'});
  await cursor.fill(await cursor.getAttribute('max'));
  if(hp)await expect(report.locator('.metrics strong').first()).toHaveText(hp);
  return report;
}
async function exportProject(page){
  const menu=page.getByTestId('workbench-project-menu');if(!await menu.evaluate(el=>el.open))await menu.locator('summary').click();
  const pending=page.waitForEvent('download');await page.getByTestId('workbench-export-project').click();
  const download=await pending,stream=await download.createReadStream();let text='';for await(const chunk of stream)text+=chunk.toString('utf8');
  if(await menu.evaluate(el=>el.open))await menu.locator('summary').click();
  return JSON.parse(text);
}
async function assertPage(page,width,errors){
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+1);
  expect(errors).toEqual([]);
}

for(const width of [1440,390]){
  test(`[boss-start] opens the scoped production editor and calculates E Q ${width}`,async({page},info)=>{
    const errors=observe(page);await page.setViewportSize({width,height:900});await page.goto('/#/workbench');
    await expect(page.getByTestId('cn-boss-release')).toContainText('Boss 固定、不攻击');
    await expect(page.getByTestId('workbench-cn-character')).toHaveValue('hero:101010');
    for(const skill of [10101014,10101024])await expect(page.locator(`[data-testid="workbench-skill-entry"][data-skill-id="${skill}"]`)).toHaveCount(0);
    await expect(page.getByTestId('workbench-timeline-action')).toHaveCount(2);
    await page.getByTestId('cn-boss-release').screenshot({path:info.outputPath('release-start.png')});
    const report=await calculate(page,'92,096');await expect(report.getByTestId('cn-report-planning-sequence')).toContainText('共 2 条动作');
    await report.screenshot({path:info.outputPath('eq-report.png')});
    await report.getByRole('button',{name:'关闭三测报告'}).click();
    await page.goto('/#/data-editor');await expect(page).toHaveURL(/#\/workbench$/);await expect(page.getByTestId('cn-boss-release')).toBeVisible();
    await assertPage(page,width,errors);
  });
  test(`[boss-mixed] loads semantic inputs and calculates actual derived variants ${width}`,async({page},info)=>{
    const errors=observe(page);await page.setViewportSize({width,height:900});await page.goto('/#/workbench');
    await loadExample(page,'mixed');
    await expect(page.getByTestId('workbench-timeline-action')).toHaveCount(6);
    const report=await calculate(page,'84,395');await expect(report.getByTestId('cn-report-planning-sequence')).toContainText('共 6 条动作');
    await report.getByTestId('cn-report-source-inputs').screenshot({path:info.outputPath('mixed-inputs.png')});
    await assertPage(page,width,errors);
  });
  test(`[boss-reentry] preserves editing undo save and JSON across actual switching ${width}`,async({page},info)=>{
    const errors=observe(page);await page.setViewportSize({width,height:900});await page.goto('/#/workbench');
    await loadExample(page,'reentry');
    const exit=page.getByRole('spinbutton',{name:'切出时点',exact:true});await exit.fill('2700');await exit.press('Tab');
    await expect(page.getByTestId('cn-switch-exit-marker')).toHaveAttribute('data-time-ms','2700');
    await page.getByTestId('workbench-undo-edit').click();await expect(exit).toHaveValue('2600');
    await page.getByTestId('workbench-save-draft').click();await page.reload();
    await expect(page.getByTestId('cn-switch-enabled')).toBeChecked();await expect(exit).toHaveValue('2600');
    const saved=await exportProject(page);expect(saved.projectTransport.cnBossScenario).toMatchObject({enemyMoves:false,enemyAttacks:false,defaultHit:true});
    await page.getByTestId('workbench-import-project-file').setInputFiles({name:'boss-project.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(saved))});
    await expect(page.getByTestId('workbench-timeline-action')).toHaveCount(4);
    const report=await calculate(page,'76,497');await expect(report.getByTestId('cn-report-player-switch').getByRole('row')).toHaveCount(4);
    await report.getByTestId('cn-report-player-switch').screenshot({path:info.outputPath('switch-report.png')});
    await assertPage(page,width,errors);
  });
  test(`[boss-loadout] calculates current cultivation Flower and four-piece effects ${width}`,async({page},info)=>{
    const errors=observe(page);await page.setViewportSize({width,height:900});await page.goto('/#/workbench');
    await loadExample(page,'empty');await page.getByTestId('cn-grade').selectOption('6');
    await page.getByTestId('cn-use-cultivation').check();await page.getByTestId('cn-use-loadout').check();
    await page.getByTestId('cn-soulessence').selectOption('10122');await page.getByTestId('cn-soulessence-level').fill('50');
    await page.getByTestId('cn-soulessence-rank').selectOption('2');await page.locator('.native-equipment summary').click();
    for(const [slot,id] of [['上装',1370111],['下装',1370211],['耳饰',1370311],['戒指',1370411]])
      await page.getByRole('combobox',{name:`${slot}装备`,exact:true}).selectOption(String(id));
    const inputs=[[10101010,0],[10101010,1400],[10101001,4000],[10101001,5300],[10101001,6600],[10101010,7300]];
    for(const [index,[skillId,time]] of inputs.entries()){
      await page.locator(skillId===10101001?'[data-testid="cn-normal-single-entry"]':`[data-testid="workbench-skill-entry"][data-skill-id="${skillId}"]`).click();
      await page.getByTestId('cn-planning-start-ms').fill(String(time));await page.getByTestId('cn-planning-start-ms').press('Tab');
      await expect(page.getByTestId('workbench-timeline-action')).toHaveCount(index+1);
    }
    expect(await page.getByTestId('workbench-timeline-action').evaluateAll(items=>items.map(e=>Number(e.dataset.startMs)))).toEqual(inputs.map(([,time])=>time));
    const report=await calculate(page);const effects=report.getByTestId('cn-report-loadout-effects');
    await expect(effects).toContainText('1 → 2');await expect(effects).toContainText('2 → 3');await expect(effects).toContainText('调谐强度提升');
    await effects.screenshot({path:info.outputPath('loadout-report.png')});await assertPage(page,width,errors);
  });
  test(`[boss-guard] rejects deferred actions and keeps ordinary editor storage intact ${width}`,async({page},info)=>{
    const errors=observe(page);await page.setViewportSize({width,height:900});await page.goto('/#/workbench');
    await expect(page.getByTestId('cn-timeline-status')).toHaveAttribute('data-status','ready',{timeout:30000});
    await page.evaluate(()=>{
      localStorage.setItem('promilia-axis-tool:workbench-draft:v18','preserved-ordinary-editor-draft');
      localStorage.setItem('promilia-axis-tool:workbench-draft:v19','preserved-current-ordinary-editor-draft');
    });
    const saved=await exportProject(page);saved.actionDrafts[0].skillId=10101014;
    await page.getByTestId('workbench-import-project-file').setInputFiles({name:'deferred-action.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(saved))});
    await expect(page.getByTestId('workbench-draft-status')).toContainText('暂缓');
    await expect(page.getByTestId('workbench-timeline-action')).toHaveCount(2);
    await page.getByTestId('workbench-save-draft').click();await page.reload();
    await expect(page.getByTestId('cn-timeline-status')).toHaveAttribute('data-status','ready',{timeout:30000});
    expect(await page.evaluate(()=>localStorage.getItem('promilia-axis-tool:workbench-draft:v18'))).toBe('preserved-ordinary-editor-draft');
    expect(await page.evaluate(()=>localStorage.getItem('promilia-axis-tool:workbench-draft:v19'))).toBe('preserved-current-ordinary-editor-draft');
    await expect(page.getByTestId('workbench-timeline-action')).toHaveCount(2);
    await page.getByTestId('cn-boss-release').screenshot({path:info.outputPath('scope-guard.png')});await assertPage(page,width,errors);
  });
}
