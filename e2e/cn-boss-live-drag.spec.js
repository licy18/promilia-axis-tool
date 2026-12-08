import {test,expect} from '@playwright/test';
const block=(page,id)=>page.locator(`[data-testid="workbench-timeline-action"][data-action-id="${id}"]`);
const ready=page=>expect(page.getByTestId('cn-timeline-status')).toHaveAttribute('data-status','ready',{timeout:30000});
const live=page=>page.getByTestId('cn-drag-feedback');
async function example(page,id){const panel=page.getByTestId('cn-boss-release');if(!await panel.evaluate(e=>e.open))await panel.locator('summary').click();await page.getByTestId(`cn-boss-example-${id}`).click();await panel.locator('summary').click();await ready(page);}
async function begin(page,id){
  const action=block(page,id);await action.scrollIntoViewIfNeeded();const rect=await action.boundingBox();
  const track=await page.getByTestId('workbench-timeline-scale-track').boundingBox();
  const viewport=await page.getByTestId('workbench-timeline-viewport').boundingBox();
  const duration=Number(await page.getByTestId('workbench-timeline-grid-preview').getAttribute('data-duration-ms'));
  const visibleLeft=Math.max(rect.x,viewport.x),visibleRight=Math.min(rect.x+rect.width,viewport.x+viewport.width);
  const x=visibleLeft+Math.min((visibleRight-visibleLeft)/2,20),y=rect.y+20;
  await page.mouse.move(x,y);await page.mouse.down();
  return async(delta,steps=8)=>page.mouse.move(x+delta*track.width/duration,y,{steps});
}
function observe(page){const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});return errors;}
for(const width of [1440,390]){
  if(process.env.PROMILIA_DRAG_PROBE)test(`probe drag geometry ${width}`,async({page},info)=>{
    await page.addInitScript(()=>{
      window.__geometry=[];const Original=window.Worker;window.Worker=class extends Original{postMessage(data,...rest){
        if(data.options)window.__geometry.push({kind:'worker',inputs:data.options.actions.map(a=>[a.id,a.startMs])});return super.postMessage(data,...rest);}};
      for(const type of ['pointerdown','pointermove','pointerup'])window.addEventListener(type,event=>{
        if(!(event.buttons&1)&&type!=='pointerup')return;
        const lane=document.querySelector('[data-testid="workbench-timeline-lane"]'),scale=document.querySelector('[data-testid="workbench-timeline-scale-track"]');
        if(lane&&scale)window.__geometry.push({kind:type,x:event.clientX,y:event.clientY,lane:lane.getBoundingClientRect().toJSON(),scale:scale.getBoundingClientRect().toJSON(),
          actions:[...document.querySelectorAll('[data-testid="workbench-timeline-action"]')].map(e=>({id:e.dataset.actionId,start:e.dataset.startMs,duration:e.dataset.durationMs,rect:e.getBoundingClientRect().toJSON()}))});
      },true);
    });
    await page.setViewportSize({width,height:1100});await page.goto('/#/workbench');await ready(page);
    const move=await begin(page,'boss-eq-2');for(const delta of [200,1200,400,420,600,2200]){await move(delta);await expect(live(page)).not.toHaveAttribute('data-status','running');
      await page.evaluate(delta=>window.__geometry.push({kind:'end',delta,text:document.querySelector('[data-testid="cn-drag-feedback"]').textContent}),delta);}
    await page.keyboard.press('Escape');await page.mouse.up();
    await info.attach('geometry',{body:JSON.stringify(await page.evaluate(()=>window.__geometry),null,2),contentType:'application/json'});
  });
  test(`[live-drag-width] changes self and adjacent occupancy before mouseup; one undo and semantic save ${width}`,async({page},info)=>{
    const errors=observe(page);await page.setViewportSize({width,height:1100});await page.goto('/#/workbench');await ready(page);
    const q=block(page,'boss-eq-2'),e=block(page,'boss-eq-1');
    if(width===390)await page.getByTestId('workbench-timeline-zoom-input').fill('1');
    const move=await begin(page,'boss-eq-2');
    const grabTop=(await q.boundingBox()).y;
    const samples=[];
    for(const delta of [200,1200,2200,420]){
      const at=Date.now();await move(delta);
      await expect(live(page)).toHaveAttribute('data-status','ready',{timeout:5000});
      await expect(e).toHaveAttribute('data-duration-ms',String(20+delta));
      await expect(q).toHaveAttribute('data-start-ms',String(20+delta));
      expect(Math.abs((await q.boundingBox()).y-grabTop)).toBeLessThan(1);
      samples.push({delta,elapsedMs:Date.now()-at});
      expect(samples.at(-1).elapsedMs).toBeLessThan(1000);
    }
    await page.getByTestId('workbench-timeline-grid-preview').screenshot({path:info.outputPath('held-widths.png')});
    await page.mouse.up();await ready(page);await expect(e).toHaveAttribute('data-duration-ms','440');
    const self=await begin(page,'boss-eq-1');await self(200);
    await expect(live(page)).toHaveAttribute('data-status','ready');await expect(e).toHaveAttribute('data-duration-ms','240');
    await expect(q).toHaveAttribute('data-start-ms','440');
    await page.keyboard.press('Escape');await page.mouse.up();await expect(e).toHaveAttribute('data-start-ms','0');await expect(e).toHaveAttribute('data-duration-ms','440');
    await page.getByTestId('workbench-save-draft').click();await page.reload();await ready(page);
    await expect(q).toHaveAttribute('data-start-ms','440');await expect(e).toHaveAttribute('data-duration-ms','440');
    expect(errors).toEqual([]);await info.attach('live-latency',{body:JSON.stringify(samples),contentType:'application/json'});
  });
  test(`[live-drag-conflict] reports blocked windows while held and removes them when returning or canceling ${width}`,async({page},info)=>{
    const errors=observe(page);await page.setViewportSize({width,height:1100});await page.goto('/#/workbench');await example(page,'mixed');
    if(width===390)await page.getByTestId('workbench-timeline-zoom-input').fill('1');
    const move=await begin(page,'boss-mixed-2');await move(-5000);
    await expect(live(page)).toHaveAttribute('data-status','blocked',{timeout:5000});
    await expect(live(page)).toContainText('冲突');await expect(block(page,'boss-mixed-2')).toHaveAttribute('data-preview-conflict','true');
    await page.getByTestId('workbench-timeline-grid-preview').screenshot({path:info.outputPath('held-conflict.png')});
    await move(0);await expect(live(page)).toHaveAttribute('data-status','ready');
    await move(-5000);await expect(live(page)).toHaveAttribute('data-status','blocked');
    await page.keyboard.press('Escape');await page.mouse.up();await expect(live(page)).toHaveAttribute('data-status','idle');
    await expect(block(page,'boss-mixed-2')).toHaveAttribute('data-start-ms','6000');await ready(page);
    await page.getByTestId('workbench-save-draft').click();await page.reload();await ready(page);
    await expect(block(page,'boss-mixed-2')).toHaveAttribute('data-start-ms','6000');expect(errors).toEqual([]);
  });
  test(`[live-drag-stream] publishes during continuous motion and Escape leaves one-step history clean ${width}`,async({page},info)=>{
    const errors=observe(page);await page.setViewportSize({width,height:1100});await page.goto('/#/workbench');await ready(page);
    await page.evaluate(()=>{window.__dragSamples=[];let previous=performance.now();window.__dragFrames=[];
      const tick=now=>{window.__dragFrames.push(now-previous);previous=now;window.__dragRaf=requestAnimationFrame(tick);};window.__dragRaf=requestAnimationFrame(tick);
      const e=document.querySelector('[data-action-id="boss-eq-1"][data-testid="workbench-timeline-action"]');
      window.__dragObserver=new MutationObserver(()=>window.__dragSamples.push({at:performance.now(),duration:Number(e.dataset.durationMs)}));
      window.__dragObserver.observe(e,{attributes:true,attributeFilter:['data-duration-ms']});});
    const move=await begin(page,'boss-eq-2');
    // A continuous 1.5s sweep gives a complete update stream even when the
    // machine is busy; no pause or mouseup is allowed to unlock publication.
    for(let i=1;i<=90;i++)await move(i*1200/90,1);
    const during=await page.evaluate(()=>({durations:window.__dragSamples.map(x=>x.duration),frames:window.__dragFrames.slice(2)}));
    expect(new Set(during.durations).size).toBeGreaterThan(2);
    await expect(live(page)).toHaveAttribute('data-status','ready');
    await expect(block(page,'boss-eq-1')).toHaveAttribute('data-duration-ms','1220');
    await move(1020,1);await page.mouse.up();
    // Releasing ahead of the newest response must not flash back to the
    // original 20ms bar while the final 1040ms input is being confirmed.
    expect([1220,1040]).toContain(Number(await block(page,'boss-eq-1').getAttribute('data-duration-ms')));
    await ready(page);await expect(block(page,'boss-eq-1')).toHaveAttribute('data-duration-ms','1040');
    await page.getByTestId('workbench-undo-edit').click();await ready(page);
    await expect(block(page,'boss-eq-2')).toHaveAttribute('data-start-ms','20');
    const cancel=await begin(page,'boss-eq-2');await cancel(800);await page.keyboard.press('Escape');await page.mouse.up();
    await expect(block(page,'boss-eq-1')).toHaveAttribute('data-duration-ms','20');
    await page.evaluate(()=>{cancelAnimationFrame(window.__dragRaf);window.__dragObserver.disconnect();});
    const sorted=during.frames.sort((a,b)=>a-b),p95=sorted[Math.floor(sorted.length*.95)];
    expect(p95).toBeLessThan(45);expect(Math.max(...sorted)).toBeLessThan(150);
    await info.attach('live-stream',{body:JSON.stringify({...during,p95,maxFrame:Math.max(...sorted)}),contentType:'application/json'});
    expect(errors).toEqual([]);
  });
  test(`[live-drag-library] previews a library insertion before releasing and cancels without saving it ${width}`,async({page},info)=>{
    const errors=observe(page);await page.setViewportSize({width,height:1100});await page.goto('/#/workbench');await ready(page);
    const panel=page.getByTestId('cn-boss-release');await panel.locator('summary').click();await page.getByTestId('cn-boss-example-empty').click();await panel.locator('summary').click();
    const entry=page.locator('[data-testid="workbench-skill-entry"][data-skill-id="10101012"]');await entry.scrollIntoViewIfNeeded();
    const from=await entry.boundingBox(),row=await page.locator('[data-testid="workbench-timeline-row"][data-lane-id="actor-101010"]').boundingBox();
    await page.mouse.move(from.x+from.width/2,from.y+from.height/2);await page.mouse.down();
    await page.mouse.move(row.x+row.width*1200/30000,row.y+90,{steps:12});
    await expect(live(page)).toHaveAttribute('data-status','ready',{timeout:5000});
    const preview=block(page,'cn-drag-insert');await expect(preview).toHaveAttribute('data-start-ms','1200');
    expect(Number(await preview.getAttribute('data-duration-ms'))).toBeGreaterThan(4000);
    await page.getByTestId('workbench-timeline-grid-preview').screenshot({path:info.outputPath('held-library.png')});
    await page.keyboard.press('Escape');await page.mouse.up();await expect(page.getByTestId('workbench-timeline-action')).toHaveCount(0);
    await page.getByTestId('workbench-save-draft').click();await page.reload();await expect(page.getByTestId('workbench-timeline-action')).toHaveCount(0);
    expect(errors).toEqual([]);
  });
  test(`[live-drag-cooldown] warns of a repeated skill cooldown before mouseup ${width}`,async({page})=>{
    const errors=observe(page);await page.setViewportSize({width,height:1100});await page.goto('/#/workbench');await ready(page);
    const panel=page.getByTestId('cn-boss-release');await panel.locator('summary').click();await page.getByTestId('cn-boss-example-empty').click();await panel.locator('summary').click();
    const entry=page.locator('[data-testid="workbench-skill-entry"][data-skill-id="10101012"]');await entry.click();await ready(page);await entry.click();await ready(page);
    if(width===390)await page.getByTestId('workbench-timeline-zoom-input').fill('1');
    const second=page.getByTestId('workbench-timeline-action').nth(1),id=await second.getAttribute('data-action-id');
    const move=await begin(page,id);await move(-200);
    await expect(live(page)).toHaveAttribute('data-status','blocked',{timeout:1000});await expect(live(page)).toContainText('来源冷却');
    await expect(second).toHaveAttribute('data-start-ms','15800');await expect(second).toHaveAttribute('data-preview-conflict','true');
    await page.keyboard.press('Escape');await page.mouse.up();await expect(second).toHaveAttribute('data-start-ms','16000');await ready(page);
    expect(errors).toEqual([]);
  });
}
