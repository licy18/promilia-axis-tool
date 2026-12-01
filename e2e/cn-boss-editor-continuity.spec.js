import {test,expect} from '@playwright/test';
const entries=(page,id)=>page.locator(`[data-testid="workbench-skill-entry"][data-skill-id="${id}"]`);
const blocks=page=>page.getByTestId('workbench-timeline-action');
const times=page=>blocks(page).evaluateAll(items=>items.map(e=>Number(e.dataset.startMs)));
const skills=page=>blocks(page).evaluateAll(items=>items.map(e=>Number(e.dataset.skillId)));
const publicBeta=async page=>(await page.getByTestId('cn-boss-release').locator('summary').textContent()).includes('公测 3217420');
const enhancedChain=async page=>await publicBeta(page)?
  [10101001,10101004,10101005,10101042,10101003,10101004,10101005]:[10101001,10101004,10101005];
async function ready(page){await expect(page.getByTestId('cn-append-queue')).toHaveCount(0,{timeout:30000});await expect(page.getByTestId('cn-timeline-status')).toHaveAttribute('data-status','ready',{timeout:30000});}
async function empty(page){await page.goto('/#/workbench');await ready(page);const p=page.getByTestId('cn-boss-release');await p.locator('summary').click();await page.getByTestId('cn-boss-example-empty').click();await p.locator('summary').click();}
function observe(page){const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});return errors;}
async function exportProject(page){
  const menu=page.getByTestId('workbench-project-menu');if(!await menu.evaluate(e=>e.open))await menu.locator('summary').click();
  const pending=page.waitForEvent('download');await page.getByTestId('workbench-export-project').click();
  const stream=await (await pending).createReadStream();let text='';for await(const chunk of stream)text+=chunk.toString('utf8');
  await menu.locator('summary').click();return JSON.parse(text);
}
async function libraryDrag(page,time){
  const viewport=page.getByTestId('workbench-timeline-viewport');await viewport.scrollIntoViewIfNeeded();const v=await viewport.boundingBox();
  await page.mouse.move(v.x+v.width/2,v.y+25);await page.keyboard.down('Shift');await page.mouse.wheel(0,-10000);await page.keyboard.up('Shift');
  const source=entries(page,10101001);await source.scrollIntoViewIfNeeded();
  const from=await source.boundingBox(),row=await page.locator('[data-testid="workbench-timeline-row"][data-lane-id="actor-101010"]').boundingBox();
  const duration=Number(await page.getByTestId('workbench-timeline-grid-preview').getAttribute('data-duration-ms'));
  await page.mouse.move(from.x+from.width/2,from.y+from.height/2);await page.mouse.down();
  await page.mouse.move(row.x+row.width*time/duration,row.y+90,{steps:12});
}
async function grab(page,target=blocks(page).first()){
  await target.scrollIntoViewIfNeeded();const r=await target.boundingBox(),v=await page.getByTestId('workbench-timeline-viewport').boundingBox();
  const left=Math.max(r.x,v.x),right=Math.min(r.x+r.width,v.x+v.width),x=left+Math.min(20,(right-left)/2),y=r.y+20;
  const track=await page.getByTestId('workbench-timeline-scale-track').boundingBox();
  const duration=Number(await page.getByTestId('workbench-timeline-grid-preview').getAttribute('data-duration-ms'));
  await page.mouse.move(x,y);await page.mouse.down();return {x,y,move:delta=>page.mouse.move(x+track.width*delta/duration,y,{steps:10})};
}
for(const width of [1440,390]){
  test(`[editor-combo-cancel] cancels an unfinished whole-chain command and its pending save ${width}`,async({page})=>{
    await page.addInitScript(()=>{
      window.__chainReplies=[];window.__holdChain=true;const Native=window.Worker;
      window.Worker=class extends Native{constructor(...args){super(...args);this.addEventListener('message',event=>{
        if(window.__holdChain&&event.isTrusted&&event.data.report?.normalChainPlan){event.stopImmediatePropagation();
          window.__chainReplies.push(()=>this.dispatchEvent(new MessageEvent('message',{data:event.data})));}
      });}};
    });
    const errors=observe(page);await page.setViewportSize({width,height:1100});await empty(page);await entries(page,10101001).click();
    await expect(page.getByTestId('cn-append-queue')).toBeVisible();await page.getByTestId('workbench-save-draft').click();
    await page.getByRole('button',{name:'取消剩余追加'}).click();await expect(blocks(page)).toHaveCount(0);
    await expect(page.getByTestId('workbench-draft-status')).toContainText('已取消');
    await expect.poll(()=>page.evaluate(()=>window.__chainReplies.length)).toBeGreaterThan(0);
    await page.evaluate(()=>{window.__holdChain=false;window.__chainReplies.splice(0).forEach(release=>release());});
    await entries(page,10101012).click();await ready(page);await expect(blocks(page)).toHaveCount(1);
    await expect(blocks(page)).toHaveAttribute('data-skill-id','10101012');expect(errors).toEqual([]);
  });
  test(`[editor-continuous] queues mixed actions with a complete combo and saves all requested inputs ${width}`,async({page})=>{
    const errors=observe(page);await page.setViewportSize({width,height:1100});await empty(page);
    for(const id of [10101013,10101001,10101012,10101010])await entries(page,id).click();
    const expected=[10101013,...await enhancedChain(page),10101012,10101010];
    await page.getByTestId('workbench-save-draft').click();await ready(page);expect(await skills(page)).toEqual(expected);
    const starts=await times(page);expect(starts.every((t,i)=>i===0||t>starts[i-1])).toBe(true);
    await page.reload();await ready(page);expect(await times(page)).toEqual(starts);expect(await skills(page)).toEqual(expected);expect(errors).toEqual([]);
  });
  test(`[editor-batch-controls] selects moves copies and deletes a combo through the original batch controls ${width}`,async({page})=>{
    const errors=observe(page);await page.setViewportSize({width,height:1100});await empty(page);await entries(page,10101001).click();await ready(page);
    const batch=page.getByTestId('workbench-action-batch-summary');await expect(batch).toContainText('普攻连段');await batch.click();
    await expect(page.locator('[data-testid="workbench-timeline-action"][data-selected="true"]')).toHaveCount(5);
    const original=await times(page);await batch.getByTestId('workbench-summary-shift-action-batch-later').click();await ready(page);
    expect(await times(page)).toEqual(original.map(t=>t+20));
    await batch.getByTestId('workbench-summary-copy-action-batch').click();await expect(blocks(page)).toHaveCount(10);
    await expect(page.getByTestId('workbench-action-batch-summary')).toHaveCount(2);
    await page.getByTestId('workbench-undo-edit').click();await ready(page);await expect(blocks(page)).toHaveCount(5);
    await page.getByTestId('workbench-action-batch-summary').getByTestId('workbench-summary-delete-action-batch').click();await expect(blocks(page)).toHaveCount(0);
    await page.getByTestId('workbench-undo-edit').click();await ready(page);await expect(blocks(page)).toHaveCount(5);expect(errors).toEqual([]);
  });
  test(`[editor-range-selection] selects chronological ranges after inserting earlier actions and preserves noncontiguous offsets ${width}`,async({page})=>{
    const errors=observe(page);await page.setViewportSize({width,height:1100});await empty(page);await entries(page,10101012).click();await ready(page);
    await page.getByTestId('cn-planning-start-ms').fill('16000');await page.getByTestId('cn-planning-start-ms').press('Tab');await ready(page);
    await libraryDrag(page,0);await page.mouse.up();await ready(page);await expect(blocks(page)).toHaveCount(6);
    await blocks(page).first().click();await blocks(page).last().click({modifiers:['Shift']});
    await expect(page.locator('[data-testid="workbench-timeline-action"][data-selected="true"]')).toHaveCount(6);
    await blocks(page).nth(2).click({modifiers:['Control']});
    const original=await blocks(page).evaluateAll(items=>items.map(e=>({id:e.dataset.actionId,t:Number(e.dataset.startMs),selected:e.dataset.selected==='true'})));
    const hold=await grab(page);await hold.move(200);await page.mouse.up();
    const changed=new Map(await blocks(page).evaluateAll(items=>items.map(e=>[e.dataset.actionId,Number(e.dataset.startMs)])));
    for(const a of original)expect(changed.get(a.id)).toBe(a.t+(a.selected?200:0));
    await page.getByTestId('workbench-undo-edit').click();await ready(page);expect(errors).toEqual([]);
  });
  test(`[editor-held-viewport] keeps all offsets while zooming during a grab and edge-scrolls before cancel ${width}`,async({page})=>{
    const errors=observe(page);await page.setViewportSize({width,height:1100});await empty(page);await entries(page,10101001).click();await ready(page);
    const original=await times(page),hold=await grab(page);await hold.move(600);
    const prior=await times(page);await page.keyboard.down('Control');await page.mouse.wheel(0,-120);await page.keyboard.up('Control');
    await expect.poll(()=>times(page)).toEqual(prior);
    await page.keyboard.down('Control');for(let i=0;i<10;i++)await page.mouse.wheel(0,120);await page.keyboard.up('Control');
    await expect.poll(()=>times(page)).toEqual(prior);
    await expect.poll(()=>blocks(page).evaluateAll(items=>{
      const rects=items.map(e=>{const r=e.getBoundingClientRect(),label=e.querySelector('.action-block-copy').getBoundingClientRect();return {x:r.x,y:r.y,right:Math.max(r.right,label.right)};});
      return rects.some((a,i)=>rects.some((b,j)=>i<j&&Math.abs(a.y-b.y)<40&&a.x<b.right-1&&b.x<a.right-1));
    })).toBe(false);
    await page.keyboard.down('Control');for(let i=0;i<10;i++)await page.mouse.wheel(0,-120);await page.keyboard.up('Control');
    await expect.poll(()=>times(page)).toEqual(prior);
    const v=page.getByTestId('workbench-timeline-viewport'),rect=await v.boundingBox(),scroll=await v.evaluate(e=>e.scrollLeft);
    await page.mouse.move(rect.x+rect.width-4,hold.y,{steps:12});await expect.poll(()=>v.evaluate(e=>e.scrollLeft)).toBeGreaterThan(scroll+50);
    const current=await times(page);expect(current.map(t=>t-current[0])).toEqual(original.map(t=>t-original[0]));
    await page.keyboard.press('Escape');await page.mouse.up();expect(await times(page)).toEqual(original);expect(errors).toEqual([]);
  });
  test(`[editor-labels] uses standard library names and compact timeline labels with full hover details ${width}`,async({page},info)=>{
    const errors=observe(page);await page.setViewportSize({width,height:1100});await page.goto('/#/workbench');await ready(page);
    for(const [id,label,flavor] of [[10101001,'普攻','画扇春'],[10101012,'星鸣技','落花影'],[10101013,'星决技','世间缘']]){
      await expect(entries(page,id).locator('.skill-entry-name')).toHaveText(label);await expect(entries(page,id).getByTestId('workbench-skill-flavor')).toHaveText(flavor);
    }
    await expect(blocks(page).first().locator('strong')).toHaveText(/^(E|星鸣技)$/);await expect(blocks(page).first()).toHaveAttribute('title',/星鸣技.*落花影/);
    if(await publicBeta(page))await expect(page.getByText(/公测当前来源/)).toBeVisible();
    const sizes=await entries(page,10101012).evaluate(e=>[parseFloat(getComputedStyle(e.querySelector('.skill-entry-name')).fontSize),parseFloat(getComputedStyle(e.querySelector('[data-testid="workbench-skill-flavor"]')).fontSize)]);
    expect(sizes[0]).toBeGreaterThan(sizes[1]);await page.screenshot({path:info.outputPath('standard-names.png')});expect(errors).toEqual([]);
  });
  test(`[single-lane-hits] keeps real widths on one layer at every zoom and treats complete normal tails as continuations ${width}`,async({page},info)=>{
    const errors=observe(page);await page.setViewportSize({width,height:1100});await empty(page);await entries(page,10101001).click();await ready(page);
    await expect(blocks(page)).toHaveCount(5);
    const before=await times(page);
    for(const zoom of ['4','1','0.5','8']){
      await page.getByTestId('workbench-timeline-zoom-input').fill(zoom);
      const geometry=await blocks(page).evaluateAll(items=>{
        const duration=Number(document.querySelector('[data-testid="workbench-timeline-grid-preview"]').dataset.durationMs);
        return items.map(e=>{const r=e.getBoundingClientRect(),label=e.querySelector('.action-block-copy').getBoundingClientRect();
          return {y:r.y,width:r.width,expected:e.offsetParent.clientWidth*Number(e.dataset.durationMs)/duration,labelWidth:label.width,title:e.title};});
      });
      expect(new Set(geometry.map(r=>r.y)).size).toBe(1);
      for(const g of geometry){expect(Math.abs(g.width-g.expected)).toBeLessThan(0.1);expect(g.labelWidth).toBeLessThanOrEqual(g.width+0.1);expect(g.title).not.toContain('打断');}
      expect(await times(page)).toEqual(before);
      if(zoom==='1'){expect(geometry[0].width).toBeLessThan(30);await expect(blocks(page).first().locator('strong')).toHaveText('A1');}
    }
    expect(await blocks(page).evaluateAll(items=>items.map(e=>e.dataset.actionOutcome))).toEqual(['complete-follow-through','complete-follow-through','complete-follow-through','complete-follow-through','natural-end']);
    await expect(blocks(page).nth(2)).toHaveAttribute('title',/尾段继续结算/);await expect(page.getByTestId('cn-action-damage-warning')).toHaveCount(0);
    await page.getByTestId('workbench-timeline-zoom-input').fill('4');
    await page.getByTestId('workbench-timeline-grid-preview').screenshot({path:info.outputPath('single-lane-normal.png')});
    await page.getByTestId('cn-planning-calculate').click();await expect(page.getByTestId('cn-combat-report')).toBeVisible({timeout:30000});
    await page.getByRole('button',{name:/^关闭(?:三测|公测)报告$/}).click();await expect(blocks(page).nth(2)).toHaveAttribute('title',/尾段继续结算/);
    await page.getByTestId('workbench-save-draft').click();await page.reload();await ready(page);expect(await times(page)).toEqual(before);
    await expect(page.getByTestId('cn-action-damage-warning')).toHaveCount(0);expect(errors).toEqual([]);
  });
  test(`[single-lane-interrupt] warns only for missing source damage and clears it after a full-damage handoff ${width}`,async({page},info)=>{
    const errors=observe(page);await page.setViewportSize({width,height:1100});await page.goto('/#/workbench');await ready(page);
    const current=await publicBeta(page);
    if(current){
      await empty(page);
      await entries(page,10101012).click();await ready(page);
      await entries(page,10101013).click();await ready(page);
      await blocks(page).nth(1).click();
      await page.getByTestId('cn-planning-start-ms').fill('600');await page.getByTestId('cn-planning-start-ms').press('Tab');await ready(page);
    }
    await expect(blocks(page).first()).toHaveAttribute('data-action-outcome','damage-interrupted');
    await expect(blocks(page).first()).toHaveAttribute('title',current?/少6次伤害/:/少8次伤害/);
    await expect(page.getByTestId('cn-action-damage-warning')).toHaveCount(1);
    await blocks(page).nth(1).click();await page.getByTestId('cn-planning-start-ms').fill('2220');await page.getByTestId('cn-planning-start-ms').press('Tab');await ready(page);
    await expect(blocks(page).first()).toHaveAttribute('data-action-outcome','complete-follow-through');await expect(blocks(page).first()).toHaveAttribute('title',/完整出伤后衔接/);
    await expect(page.getByTestId('cn-action-damage-warning')).toHaveCount(0);
    await page.getByTestId('workbench-undo-edit').click();await ready(page);await expect(page.getByTestId('cn-action-damage-warning')).toHaveCount(1);
    await page.getByTestId('workbench-redo-edit').click();await ready(page);await expect(page.getByTestId('cn-action-damage-warning')).toHaveCount(0);
    await page.getByTestId('workbench-timeline-grid-preview').screenshot({path:info.outputPath('complete-handoff.png')});expect(errors).toEqual([]);
  });
  test(`[editor-combo-drop] drags an entire normal chain and commits one reversible saved operation ${width}`,async({page},info)=>{
    const errors=observe(page);await page.setViewportSize({width,height:1100});await empty(page);await libraryDrag(page,1200);
    await expect(page.locator('[data-testid="workbench-timeline-action"][data-action-id^="cn-drag-insert"]')).toHaveCount(5,{timeout:30000});
    await page.mouse.up();await page.getByTestId('workbench-save-draft').click();await ready(page);
    await expect(blocks(page)).toHaveCount(5);expect((await times(page))[0]).toBe(1200);
    expect(await blocks(page).evaluateAll(items=>items.map(e=>Number(e.dataset.skillId)))).toEqual([10101001,10101002,10101003,10101004,10101005]);
    await expect(page.locator('[data-testid="workbench-timeline-action"][data-selected="true"]')).toHaveCount(5);
    const starts=await times(page);await page.getByTestId('workbench-undo-edit').click();await expect(blocks(page)).toHaveCount(0);
    await page.getByTestId('workbench-redo-edit').click();await ready(page);expect(await times(page)).toEqual(starts);
    await page.getByTestId('workbench-save-draft').click();await page.reload();await ready(page);expect(await times(page)).toEqual(starts);
    expect(new Set(await blocks(page).evaluateAll(items=>items.map(e=>e.dataset.batchId))).size).toBe(1);
    const saved=await exportProject(page);expect(saved.actionDrafts).toHaveLength(5);
    expect(saved.actionDrafts.every(a=>a.generationBatch?.source==='cn-normal-input-chain'&&!Object.hasOwn(a,'displayDurationMs'))).toBe(true);
    const panel=page.getByTestId('cn-boss-release');await panel.locator('summary').click();await page.getByTestId('cn-boss-example-empty').click();await panel.locator('summary').click();
    await page.getByTestId('workbench-import-project-file').setInputFiles({name:'normal-chain.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(saved))});await ready(page);
    expect(await times(page)).toEqual(starts);await expect(page.getByTestId('workbench-action-batch-summary')).toHaveCount(1);
    await page.getByTestId('workbench-timeline-grid-preview').screenshot({path:info.outputPath('full-normal-chain.png')});expect(errors).toEqual([]);
  });
  test(`[editor-combo-state] follows the enhanced chain and retains an explicit single-input entry ${width}`,async({page})=>{
    const errors=observe(page);await page.setViewportSize({width,height:1100});await empty(page);await entries(page,10101013).click();await ready(page);
    await entries(page,10101001).click();await ready(page);
    expect(await skills(page)).toEqual([10101013,...await enhancedChain(page)]);
    await page.getByTestId('workbench-undo-edit').click();await ready(page);await expect(blocks(page)).toHaveCount(1);
    await page.getByTestId('cn-normal-single-entry').click();await ready(page);await expect(blocks(page)).toHaveCount(2);expect(errors).toEqual([]);
  });
  test(`[editor-group-drag] preserves offsets and one undo across group movement scrolling and cancellation ${width}`,async({page})=>{
    const errors=observe(page);await page.setViewportSize({width,height:1100});await empty(page);await entries(page,10101001).click();await ready(page);
    const before=await times(page),drag=await grab(page);await drag.move(400);await page.mouse.up();await ready(page);
    expect(await times(page)).toEqual(before.map(t=>t+400));
    await page.getByTestId('workbench-undo-edit').click();await ready(page);expect(await times(page)).toEqual(before);
    await page.getByTestId('workbench-redo-edit').click();await ready(page);
    const stable=await times(page);const hold=await grab(page);await hold.move(200);
    const viewport=page.getByTestId('workbench-timeline-viewport');
    await page.keyboard.down('Shift');await page.mouse.wheel(0,150);await page.keyboard.up('Shift');
    await expect.poll(()=>viewport.evaluate(e=>e.scrollLeft)).toBeGreaterThan(0);
    const current=await times(page);expect(current.map(t=>t-current[0])).toEqual(stable.map(t=>t-stable[0]));
    await page.keyboard.press('Escape');await page.mouse.up();expect(await times(page)).toEqual(stable);
    await expect(page.locator('[data-testid="workbench-timeline-action"][data-selected="true"]')).toHaveCount(5);expect(errors).toEqual([]);
  });
  test(`[editor-zoom-anchor] zooms about the pointer and synchronizes wheel scrolling without changing inputs ${width}`,async({page})=>{
    const errors=observe(page);await page.setViewportSize({width,height:1100});await empty(page);await entries(page,10101001).click();await ready(page);
    const before=await times(page),v=page.getByTestId('workbench-timeline-viewport'),scale=page.getByTestId('workbench-timeline-scale-viewport');
    await v.scrollIntoViewIfNeeded();const rect=await v.boundingBox(),x=rect.x+rect.width*.6,y=rect.y+30;
    await page.mouse.move(x,y);await page.keyboard.down('Shift');await page.mouse.wheel(0,500);await page.keyboard.up('Shift');
    await expect.poll(()=>v.evaluate(e=>e.scrollLeft)).toBeGreaterThan(400);
    const timeAt=()=>page.evaluate(x=>{const v=document.querySelector('[data-testid="workbench-timeline-viewport"]'),t=document.querySelector('[data-testid="workbench-timeline-scale-track"]');return (v.scrollLeft+x-v.getBoundingClientRect().left)/t.getBoundingClientRect().width*30000;},x);
    const anchor=await timeAt(),oldWidth=(await page.getByTestId('workbench-timeline-scale-track').boundingBox()).width;
    await page.keyboard.down('Control');await page.mouse.wheel(0,-120);await page.keyboard.up('Control');
    await expect.poll(async()=>(await page.getByTestId('workbench-timeline-scale-track').boundingBox()).width).toBeGreaterThan(oldWidth);
    expect(Math.abs(await timeAt()-anchor)).toBeLessThan(20);
    expect(Math.abs(await v.evaluate(e=>e.scrollLeft)-await scale.evaluate(e=>e.scrollLeft))).toBeLessThan(1);
    expect(await times(page)).toEqual(before);expect(errors).toEqual([]);
  });
}
