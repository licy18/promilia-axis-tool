import {test,expect} from '@playwright/test';

const actions=page=>page.getByTestId('workbench-timeline-action');
const action=(page,id)=>page.locator(`[data-testid="workbench-timeline-action"][data-action-id="${id}"]`);
async function ready(page){
  await expect(page.getByTestId('cn-append-queue')).toHaveCount(0,{timeout:30000});
  await expect(page.getByTestId('cn-timeline-status')).toHaveAttribute('data-status','ready',{timeout:30000});
}
async function example(page,id){
  const panel=page.getByTestId('cn-boss-release');if(!await panel.evaluate(e=>e.open))await panel.locator('summary').click();
  await page.getByTestId(`cn-boss-example-${id}`).click();await panel.locator('summary').click();
}
function observe(page){const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});return errors;}
async function exportProject(page){
  const menu=page.getByTestId('workbench-project-menu');if(!await menu.evaluate(e=>e.open))await menu.locator('summary').click();
  const pending=page.waitForEvent('download');await page.getByTestId('workbench-export-project').click();
  const download=await pending,stream=await download.createReadStream();let text='';for await(const chunk of stream)text+=chunk.toString('utf8');
  if(await menu.evaluate(e=>e.open))await menu.locator('summary').click();return JSON.parse(text);
}
async function dropSkill(page,skillId,startMs){
  const entry=page.locator(skillId===10101001?'[data-testid="cn-normal-single-entry"]':`[data-testid="workbench-skill-entry"][data-skill-id="${skillId}"]`);await entry.scrollIntoViewIfNeeded();
  const row=page.locator('[data-testid="workbench-timeline-row"][data-lane-id="actor-101010"]');
  const viewport=page.getByTestId('workbench-timeline-viewport');
  // Zoom out so the entire short sequence is reachable, including on phones.
  await page.getByTestId('workbench-timeline-zoom-input').fill('1');await viewport.evaluate(e=>{e.scrollLeft=0;});
  await entry.scrollIntoViewIfNeeded();const from=await entry.boundingBox(),to=await row.boundingBox();
  await page.mouse.move(from.x+from.width/2,from.y+from.height/2);await page.mouse.down();
  await page.mouse.move(to.x+to.width*startMs/30000,to.y+75,{steps:14});await page.mouse.up();
}
async function starts(page){return actions(page).evaluateAll(els=>els.map(e=>Number(e.dataset.startMs)));}

for(const width of [1440,390]){
  test(`[boss-extent] fits real occupancy and rejects shrinking through an action before save restore ${width}`,async({page})=>{
    const errors=observe(page);await page.setViewportSize({width,height:1100});await page.goto('/#/workbench');await example(page,'empty');
    await page.locator('[data-testid="workbench-skill-entry"][data-skill-id="10101012"]').click();await ready(page);
    const field=page.getByTestId('cn-planning-start-ms');await field.fill('28000');await field.press('Tab');await ready(page);
    const duration=page.getByTestId('workbench-timeline-duration-select');await expect(duration).toHaveValue('60000');
    const target=actions(page);await expect(target).toHaveAttribute('data-duration-ms','4620');
    const block=await target.boundingBox(),track=await page.getByTestId('workbench-timeline-scale-track').boundingBox();expect(Math.abs(block.width-track.width*4620/60000)).toBeLessThan(1.1);
    await duration.selectOption('30000');await expect(duration).toHaveValue('60000');await expect(page.getByTestId('workbench-draft-status')).toContainText('无法缩短');
    await page.getByTestId('workbench-save-draft').click();await page.reload();await ready(page);await expect(duration).toHaveValue('60000');await expect(target).toHaveAttribute('data-start-ms','28000');
    await field.fill('0');await field.press('Tab');await ready(page);await duration.selectOption('30000');await expect(duration).toHaveValue('30000');expect(errors).toEqual([]);
  });
  test(`[boss-shortcuts] uses the same 20ms and 80ms steps with or without block focus ${width}`,async({page})=>{
    const errors=observe(page);await page.setViewportSize({width,height:1100});await page.goto('/#/workbench');await example(page,'empty');
    await page.locator('[data-testid="workbench-skill-entry"][data-skill-id="10101012"]').click();await ready(page);
    const target=actions(page);await target.focus();await page.keyboard.press('Shift+ArrowRight');await expect(target).toHaveAttribute('data-start-ms','80');
    await page.getByTestId('workbench-undo-edit').click();await ready(page);
    await page.locator('body').click({position:{x:5,y:5}});await page.keyboard.press('Shift+ArrowRight');await expect(target).toHaveAttribute('data-start-ms','80');
    await page.keyboard.press('ArrowLeft');await expect(target).toHaveAttribute('data-start-ms','60');await ready(page);
    const field=page.getByTestId('cn-planning-start-ms');await field.focus();await page.keyboard.press('Delete');await expect(target).toHaveCount(1);
    await field.fill('240');await field.press('Tab');await ready(page);await expect(target).toHaveAttribute('data-start-ms','240');expect(errors).toEqual([]);
  });
  test(`[boss-queue-cancel] cancels pending clicks and never appends them into another scenario ${width}`,async({page})=>{
    const errors=observe(page);await page.setViewportSize({width,height:1100});await page.goto('/#/workbench');await ready(page);await example(page,'empty');
    const normal=page.getByTestId('cn-normal-single-entry');await normal.scrollIntoViewIfNeeded();const r=await normal.boundingBox();
    for(let i=0;i<6;i++)await page.mouse.click(r.x+r.width/2,r.y+r.height/2,{delay:10});
    await expect(page.getByTestId('cn-append-queue')).toBeVisible();await page.getByTestId('workbench-save-draft').click();
    await page.getByRole('button',{name:'取消剩余追加',exact:true}).click();await expect(page.getByTestId('workbench-draft-status')).toContainText('已取消');
    const retained=await actions(page).count();expect(retained).toBeLessThan(6);await ready(page);await expect(actions(page)).toHaveCount(retained);
    await page.getByTestId('workbench-save-draft').click();await example(page,'empty');await expect(actions(page)).toHaveCount(0);
    await page.reload();await expect(page.getByTestId('cn-timeline-status')).toHaveAttribute('data-status','idle');await expect(actions(page)).toHaveCount(0);await expect(page.getByTestId('cn-append-queue')).toHaveCount(0);
    expect(errors).toEqual([]);
  });
  test(`[boss-burst] serializes real rapid clicks and saves every requested action ${width}`,async({page},info)=>{
    const errors=observe(page);await page.setViewportSize({width,height:1100});await page.goto('/#/workbench');await ready(page);await example(page,'empty');
    const normal=page.getByTestId('cn-normal-single-entry');
    await normal.scrollIntoViewIfNeeded();const r=await normal.boundingBox();
    await page.mouse.move(r.x+r.width/2,r.y+r.height/2);
    for(let i=0;i<5;i++)await page.mouse.click(r.x+r.width/2,r.y+r.height/2,{delay:10});
    await page.getByTestId('workbench-save-draft').click();
    await expect(actions(page)).toHaveCount(5,{timeout:30000});await ready(page);
    await expect(page.getByTestId('workbench-draft-status')).toContainText('已保存草稿');
    expect(await starts(page)).toEqual([0,3620,7240,10860,14480]);
    await page.reload();await ready(page);expect(await starts(page)).toEqual([0,3620,7240,10860,14480]);
    await page.getByTestId('workbench-timeline-grid-preview').screenshot({path:info.outputPath('burst-restored.png')});
    await example(page,'empty');await normal.scrollIntoViewIfNeeded();const from=await normal.boundingBox();
    for(let i=0;i<2;i++)await page.mouse.click(from.x+from.width/2,from.y+from.height/2,{delay:10});
    const saved=await exportProject(page);expect(saved.actionDrafts.map(a=>a.startMs)).toEqual([0,3620]);await ready(page);expect(errors).toEqual([]);
  });
  test(`[boss-scroll] keeps pointer time aligned after zoom scrolling and scrolling during a drag ${width}`,async({page},info)=>{
    const errors=observe(page);await page.setViewportSize({width,height:1100});await page.goto('/#/workbench');await example(page,'empty');
    await dropSkill(page,10101012,6000);await ready(page);const target=actions(page);await expect(target).toHaveAttribute('data-start-ms','6000');
    await page.getByTestId('workbench-timeline-zoom-input').fill('2');await expect(page.getByTestId('workbench-timeline-zoom-value')).toHaveText('2x');
    await page.getByTestId('workbench-timeline-zoom-input').fill('4');await target.scrollIntoViewIfNeeded();
    const viewport=page.getByTestId('workbench-timeline-viewport'),rect=await target.boundingBox(),track=await page.getByTestId('workbench-timeline-scale-track').boundingBox();
    const visible=await viewport.boundingBox(),hitLeft=Math.max(rect.x,visible.x),hitRight=Math.min(rect.x+rect.width,visible.x+visible.width);
    const left=await viewport.evaluate(e=>e.scrollLeft),x=hitLeft+Math.min(35,(hitRight-hitLeft)/2),y=rect.y+20,delta=track.width*200/30000;
    await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+delta,y,{steps:6});await page.mouse.wheel(96,0);
    await expect.poll(()=>viewport.evaluate(e=>e.scrollLeft)).toBeGreaterThan(left);
    const scrollDelta=await viewport.evaluate((e,initial)=>e.scrollLeft-initial,left);
    await page.mouse.move(x+delta,y,{steps:2});await page.mouse.up();
    const expected=Math.round((6000+200+scrollDelta*30000/track.width)/20)*20;
    await expect(target).toHaveAttribute('data-start-ms',String(expected));await ready(page);
    const scale=await page.getByTestId('workbench-timeline-scale-viewport').evaluate(e=>e.scrollLeft),lane=await viewport.evaluate(e=>e.scrollLeft);expect(scale).toBe(lane);
    await page.getByTestId('workbench-undo-edit').click();await ready(page);await expect(target).toHaveAttribute('data-start-ms','6000');
    await page.getByTestId('workbench-timeline-grid-preview').screenshot({path:info.outputPath('scroll-drag.png')});expect(errors).toEqual([]);
  });
  test(`[boss-sequence] authors source successors by actual library dragging then restores them ${width}`,async({page},info)=>{
    const errors=observe(page);await page.setViewportSize({width,height:1100});await page.goto('/#/workbench');await example(page,'empty');
    for(const time of [0,600,1500,2600])await dropSkill(page,10101001,time);
    await expect(actions(page)).toHaveCount(4);await ready(page);expect(await starts(page)).toEqual([0,600,1500,2600]);
    expect(await actions(page).evaluateAll(els=>els.map(e=>e.dataset.skillId))).toEqual(['10101001','10101002','10101003','10101004']);
    for(let index=0;index<4;index++)await expect(actions(page).nth(index)).toHaveAttribute('title',new RegExp(`第${index+1}段`));
    const saved=await exportProject(page);expect(saved.actionDrafts.map(a=>a.skillId)).toEqual(Array(4).fill(10101001));
    await page.getByTestId('workbench-save-draft').click();await page.reload();await ready(page);
    expect(await starts(page)).toEqual([0,600,1500,2600]);
    expect(await actions(page).evaluateAll(els=>els.map(e=>e.dataset.skillId))).toEqual(['10101001','10101002','10101003','10101004']);
    await page.getByTestId('workbench-timeline-grid-preview').screenshot({path:info.outputPath('source-chain-restored.png')});expect(errors).toEqual([]);
  });
  test(`[boss-clipboard] box selects and pastes a fragment after its computed occupancy ${width}`,async({page},info)=>{
    const errors=observe(page);await page.setViewportSize({width,height:1100});await page.goto('/#/workbench');await example(page,'empty');
    const normal=page.getByTestId('cn-normal-single-entry');
    await normal.click();await ready(page);await normal.click();await ready(page);
    const first=actions(page).nth(0),second=actions(page).nth(1);
    await expect(first).toHaveAttribute('data-selected','false');await expect(second).toHaveAttribute('data-selected','true');
    await page.getByTestId('workbench-timeline-box-select-toggle').click();await first.scrollIntoViewIfNeeded();
    const rect=await first.boundingBox(),visible=await page.getByTestId('workbench-timeline-viewport').boundingBox();
    const hitLeft=Math.max(rect.x,visible.x),hitRight=Math.min(rect.x+rect.width,visible.x+visible.width);
    const x=hitLeft+Math.min(35,(hitRight-hitLeft)/3),y=rect.y+rect.height-2;
    await page.mouse.move(x,y+14);await page.mouse.down();await page.mouse.move(x+15,rect.y-3,{steps:6});await page.mouse.up();
    await expect(first).toHaveAttribute('data-selected','true');await expect(second).toHaveAttribute('data-selected','false');await page.getByTestId('workbench-timeline-box-select-toggle').click();
    await first.focus();await page.keyboard.press('Control+c');await second.click();await page.keyboard.press('Delete');await expect(actions(page)).toHaveCount(1);await ready(page);
    await page.keyboard.press('Control+v');
    await expect(actions(page)).toHaveCount(2);expect(await starts(page)).toEqual([0,3620]);await ready(page);
    await page.keyboard.press('Control+v');await expect(actions(page)).toHaveCount(3);expect(await starts(page)).toEqual([0,3620,7240]);await ready(page);
    await page.getByTestId('workbench-save-draft').click();await page.reload();await ready(page);expect(await starts(page)).toEqual([0,3620,7240]);
    await page.getByTestId('workbench-timeline-grid-preview').screenshot({path:info.outputPath('clipboard-fragment.png')});expect(errors).toEqual([]);
  });
  test(`[boss-workspace] preserves independent scenarios cultivation switches and semantic JSON ${width}`,async({page},info)=>{
    const errors=observe(page);await page.setViewportSize({width,height:1100});await page.goto('/#/workbench');await example(page,'reentry');await ready(page);
    await page.getByTestId('workbench-scenario-rename').click();await page.getByTestId('workbench-scenario-rename-input').fill('切人原方案');await page.getByTestId('workbench-scenario-rename-input').press('Enter');
    const original=await page.getByTestId('workbench-scenario-bar').getAttribute('data-active-scenario-id');
    await page.getByTestId('workbench-scenario-duplicate').click();await ready(page);
    await page.getByTestId('workbench-scenario-rename').click();await page.getByTestId('workbench-scenario-rename-input').fill('调整方案');await page.getByTestId('workbench-scenario-rename-input').press('Enter');
    const modified=await page.getByTestId('workbench-scenario-bar').getAttribute('data-active-scenario-id');expect(modified).not.toBe(original);
    await page.getByRole('spinbutton',{name:'切出时点',exact:true}).fill('2700');await page.getByRole('spinbutton',{name:'切出时点',exact:true}).press('Tab');
    await page.getByTestId('cn-grade').selectOption('3');await ready(page);
    await page.locator(`[data-testid="workbench-scenario-tab"][data-scenario-id="${original}"]`).click();await ready(page);
    await expect(page.getByRole('spinbutton',{name:'切出时点',exact:true})).toHaveValue('2600');await expect(page.getByTestId('cn-grade')).toHaveValue('2');
    await page.locator(`[data-testid="workbench-scenario-tab"][data-scenario-id="${modified}"]`).click();await ready(page);
    await expect(page.getByRole('spinbutton',{name:'切出时点',exact:true})).toHaveValue('2700');await expect(page.getByTestId('cn-grade')).toHaveValue('3');
    await page.getByTestId('workbench-save-draft').click();await page.reload();await ready(page);const saved=await exportProject(page);
    await example(page,'empty');await page.getByTestId('workbench-import-project-file').setInputFiles({name:'continued-workspace.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(saved))});await ready(page);
    await expect(page.getByTestId('workbench-scenario-name')).toHaveText('调整方案');await expect(page.getByTestId('cn-grade')).toHaveValue('3');
    await expect(page.getByRole('spinbutton',{name:'切出时点',exact:true})).toHaveValue('2700');expect(await starts(page)).toEqual([0,2500,5000,7500]);
    const restored=await exportProject(page);expect(restored.actionDrafts).toEqual(saved.actionDrafts);expect(restored.scenarioWorkspace).toEqual(saved.scenarioWorkspace);
    await page.getByTestId('cn-switch-exit-marker').screenshot({path:info.outputPath('workspace-restored.png')});expect(errors).toEqual([]);
  });
}
