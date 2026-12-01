import { test,expect } from '@playwright/test';

const block=(page,id)=>page.locator(`[data-testid="workbench-timeline-action"][data-action-id="${id}"]`);
async function ready(page){await expect(page.getByTestId('cn-timeline-status')).toHaveAttribute('data-status','ready',{timeout:30000});}
async function example(page,id){
  const panel=page.getByTestId('cn-boss-release');
  if(!await panel.evaluate(e=>e.open))await panel.locator('summary').click();
  await page.getByTestId(`cn-boss-example-${id}`).click();await panel.locator('summary').click();
}
function observe(page){
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});return errors;
}
async function dragBy(page,target,deltaMs,{cancel=false}={}){
  await target.scrollIntoViewIfNeeded();
  const rect=await target.boundingBox(),track=await page.getByTestId('workbench-timeline-scale-track').boundingBox();
  const viewport=await page.getByTestId('workbench-timeline-viewport').boundingBox();
  const duration=Number(await page.getByTestId('workbench-timeline-grid-preview').getAttribute('data-duration-ms'));
  const left=Math.max(rect.x,viewport.x),right=Math.min(rect.x+rect.width,viewport.x+viewport.width);
  const x=left+Math.min((right-left)/2,35),y=rect.y+20;
  await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+track.width*deltaMs/duration,y,{steps:8});
  if(cancel)await page.keyboard.press('Escape');await page.mouse.up();
}
async function dragLibrary(page,timeMs,{cancel=false}={}){
  const source=page.locator('[data-testid="workbench-skill-entry"][data-skill-id="10101012"]');
  await source.scrollIntoViewIfNeeded();
  const row=page.locator('[data-testid="workbench-timeline-row"][data-lane-id="actor-101010"]');
  const from=await source.boundingBox(),to=await row.boundingBox();
  const duration=Number(await page.getByTestId('workbench-timeline-grid-preview').getAttribute('data-duration-ms'));
  await page.mouse.move(from.x+from.width/2,from.y+from.height/2);await page.mouse.down();
  await page.mouse.move(to.x+to.width*timeMs/duration,to.y+90,{steps:12});
  if(cancel)await page.keyboard.press('Escape');await page.mouse.up();
}
for(const width of [1440,390]){
  test(`[boss-append] appends the same skill after its source cooldown instead of the editing placeholder ${width}`,async({page})=>{
    const errors=observe(page);await page.setViewportSize({width,height:1100});await page.goto('/#/workbench');await example(page,'empty');
    const entry=page.locator('[data-testid="workbench-skill-entry"][data-skill-id="10101012"]');
    await entry.click();await ready(page);await entry.click();await ready(page);
    await expect(page.getByTestId('workbench-timeline-action')).toHaveCount(2);
    await expect(page.getByTestId('workbench-timeline-action').nth(1)).toHaveAttribute('data-start-ms','16000');expect(errors).toEqual([]);
  });
  test(`[boss-grid] repairs an off-grid saved input through the real drag interaction ${width}`,async({page})=>{
    const errors=observe(page);await page.setViewportSize({width,height:1100});await page.goto('/#/workbench');await example(page,'empty');
    await page.locator('[data-testid="workbench-skill-entry"][data-skill-id="10101012"]').click();await ready(page);
    await page.getByTestId('cn-planning-start-ms').fill('17');await page.getByTestId('cn-planning-start-ms').press('Tab');
    await expect(page.getByTestId('cn-timeline-status')).toHaveAttribute('data-status','blocked');
    const action=page.getByTestId('workbench-timeline-action');await dragBy(page,action,200);
    await expect(action).toHaveAttribute('data-start-ms','220');await ready(page);expect(errors).toEqual([]);
  });
  test(`[boss-display] reuses the Workbench layout with readable names icons and actual occupancy ${width}`,async({page},info)=>{
    const errors=observe(page);await page.setViewportSize({width,height:1100});await page.goto('/#/workbench');await ready(page);
    await expect(page.locator('.workbench-grid.cn-planning-workspace > .primary-flow')).toHaveCount(1);
    for(const skill of [10101001,10101010,10101012,10101013,10101021]){
      const entry=page.locator(`[data-testid="workbench-skill-entry"][data-skill-id="${skill}"]`);
      await expect(entry.locator('img')).toHaveCount(1);
      const readable=await entry.locator('.skill-entry-name').evaluate(e=>({width:e.clientWidth,text:e.scrollWidth}));
      expect(readable.width).toBeGreaterThan(100);expect(readable.text).toBeLessThanOrEqual(readable.width+1);
    }
    await expect(block(page,'boss-eq-1')).toHaveAttribute('data-duration-ms','20');
    await expect(block(page,'boss-eq-1')).toHaveAttribute('data-timing-status','computed');
    await expect(block(page,'boss-eq-1')).toHaveAttribute('title',/星鸣技.*落花影.*0.02秒/);
    await expect(block(page,'boss-eq-1').locator('.action-block-copy strong')).toHaveText('E');
    await expect(block(page,'boss-eq-1').locator('img')).toHaveCount(0);
    const span=await block(page,'boss-eq-1').boundingBox(),track=await page.getByTestId('workbench-timeline-scale-track').boundingBox();
    expect(span.width).toBeLessThan(5);expect(Math.abs(span.width-track.width*20/30000)).toBeLessThan(1.1);
    expect(span.y).toBe((await block(page,'boss-eq-2').boundingBox()).y);
    await expect(page.getByTestId('workbench-action-duration-handle')).toHaveCount(0);
    await page.getByTestId('workbench-timeline-grid-preview').scrollIntoViewIfNeeded();await page.screenshot({path:info.outputPath('workbench-layout.png')});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+1);expect(errors).toEqual([]);
  });
  test(`[boss-drag] moves selected actions by physical pixels on one grid and cancels with Escape ${width}`,async({page},info)=>{
    const errors=observe(page);await page.setViewportSize({width,height:1100});await page.goto('/#/workbench');await example(page,'mixed');await ready(page);
    const first=block(page,'boss-mixed-2'),second=block(page,'boss-mixed-3');
    await first.click();await second.click({modifiers:['Control']});
    await expect(first).toHaveAttribute('data-selected','true');await expect(second).toHaveAttribute('data-selected','true');
    await dragBy(page,first,200);
    await expect(first).toHaveAttribute('data-start-ms','6200');await expect(second).toHaveAttribute('data-start-ms','7500');
    await page.getByTestId('workbench-undo-edit').click();await expect(first).toHaveAttribute('data-start-ms','6000');await expect(second).toHaveAttribute('data-start-ms','7300');await ready(page);
    await expect(first).toHaveAttribute('data-selected','true');await expect(second).toHaveAttribute('data-selected','true');
    await dragBy(page,first,400,{cancel:true});await expect(first).toHaveAttribute('data-start-ms','6000');await expect(second).toHaveAttribute('data-start-ms','7300');
    await expect(first).toHaveAttribute('data-selected','true');await expect(second).toHaveAttribute('data-selected','true');
    await first.focus();await page.keyboard.press('ArrowRight');await expect(first).toHaveAttribute('data-start-ms','6020');await expect(second).toHaveAttribute('data-start-ms','7320');
    await page.getByTestId('workbench-undo-edit').click();await ready(page);
    await page.getByTestId('workbench-timeline-grid-preview').screenshot({path:info.outputPath('drag-restored.png')});expect(errors).toEqual([]);
  });
  test(`[boss-library-drag] inserts from the existing action library without duplicate clicks ${width}`,async({page},info)=>{
    const errors=observe(page);await page.setViewportSize({width,height:1100});await page.goto('/#/workbench');await example(page,'empty');
    await dragLibrary(page,1600,{cancel:true});await expect(page.getByTestId('workbench-timeline-action')).toHaveCount(0);
    await dragLibrary(page,1600);await expect(page.getByTestId('workbench-timeline-action')).toHaveCount(1);
    const action=page.getByTestId('workbench-timeline-action');await expect(action).toHaveAttribute('data-start-ms','1600');await ready(page);
    expect(Number(await action.getAttribute('data-duration-ms'))).toBeGreaterThan(4000);
    await page.getByTestId('workbench-save-draft').click();await page.reload();await ready(page);
    await expect(action).toHaveAttribute('data-start-ms','1600');await expect(action).toHaveAttribute('data-timing-status','computed');
    await page.getByTestId('workbench-timeline-grid-preview').screenshot({path:info.outputPath('library-dropped.png')});expect(errors).toEqual([]);
  });
  test(`[boss-context] preserves the original copy paste delete undo and semantic save controls ${width}`,async({page},info)=>{
    const errors=observe(page);await page.setViewportSize({width,height:1100});await page.goto('/#/workbench');await example(page,'empty');
    await page.locator('[data-testid="workbench-skill-entry"][data-skill-id="10101012"]').click();await ready(page);
    const first=page.getByTestId('workbench-timeline-action');await first.click({button:'right'});
    await expect(page.getByTestId('workbench-action-context-nudge-right')).toContainText('20ms');
    await page.getByTestId('workbench-action-context-copy').click();await page.keyboard.press('Control+v');
    await expect(page.getByTestId('workbench-timeline-action')).toHaveCount(2);
    await page.getByTestId('cn-planning-start-ms').fill('16000');await page.getByTestId('cn-planning-start-ms').press('Tab');await ready(page);
    const actions=page.getByTestId('workbench-timeline-action');
    for(const time of await actions.evaluateAll(items=>items.map(e=>Number(e.dataset.startMs))))expect(time%20).toBe(0);
    const copied=actions.nth(1);await copied.focus();await page.keyboard.press('Delete');await expect(actions).toHaveCount(1);
    await page.getByTestId('workbench-undo-edit').click();await expect(actions).toHaveCount(2);await page.getByTestId('workbench-save-draft').click();await page.reload();await ready(page);
    await expect(actions).toHaveCount(2);await page.getByTestId('workbench-timeline-grid-preview').screenshot({path:info.outputPath('context-restored.png')});expect(errors).toEqual([]);
  });
}
