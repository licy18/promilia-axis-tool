import {test,expect} from '@playwright/test';
const entries=(page,id)=>page.locator(`[data-testid="workbench-skill-entry"][data-skill-id="${id}"]`);
const blocks=page=>page.getByTestId('workbench-timeline-action');
const times=page=>blocks(page).evaluateAll(items=>items.map(e=>Number(e.dataset.startMs)));
const skills=page=>blocks(page).evaluateAll(items=>items.map(e=>Number(e.dataset.skillId)));
const sampleMenu=page=>page.getByTestId('cn-boss-release').locator(':scope > summary');
const publicBeta=async page=>(await sampleMenu(page).getAttribute('title')??await sampleMenu(page).textContent()).includes('公测 3217420');
const enhancedChain=async page=>await publicBeta(page)?
  [10101001,10101004,10101005,10101042,10101003,10101004,10101005]:[10101001,10101004,10101005];
async function ready(page){await expect(page.getByTestId('cn-append-queue')).toHaveCount(0,{timeout:30000});await expect(page.getByTestId('cn-timeline-status')).toHaveAttribute('data-status','ready',{timeout:30000});}
async function loadExample(page,id){
  const panel=page.getByTestId('cn-boss-release');
  if(!await panel.evaluate(element=>element.open))await sampleMenu(page).click();
  await page.getByTestId(`cn-boss-example-${id}`).click();
  if(await panel.evaluate(element=>element.open))await sampleMenu(page).click();
}
const loadEmptyExample=page=>loadExample(page,'empty');
async function empty(page){await page.goto('/#/workbench');await sampleMenu(page).waitFor();await loadEmptyExample(page);}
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
  await page.mouse.move(row.x+row.width*time/duration,row.y+row.height/2,{steps:12});
}
async function grab(page,target=blocks(page).first()){
  await target.scrollIntoViewIfNeeded();const r=await target.boundingBox(),v=await page.getByTestId('workbench-timeline-viewport').boundingBox();
  const left=Math.max(r.x,v.x),right=Math.min(r.x+r.width,v.x+v.width),x=left+Math.min(20,(right-left)/2),y=r.y+20;
  const track=await page.getByTestId('workbench-timeline-scale-track').boundingBox();
  const duration=Number(await page.getByTestId('workbench-timeline-grid-preview').getAttribute('data-duration-ms'));
  await page.mouse.move(x,y);await page.mouse.down();return {x,y,move:delta=>page.mouse.move(x+track.width*delta/duration,y,{steps:10})};
}

for (const width of [1440, 390]) {
  test(`[lane-editing] follows the selected owner and guides a held drop at ${width}px`, async ({ page }, info) => {
    const errors = observe(page);
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto('/#/workbench');
    test.skip(!await publicBeta(page), '公测六轴');
    const owner = page.getByRole('button', { name: '涂山小玉', exact: true });
    const ally = page.getByRole('button', { name: '莉莉', exact: true });
    const library = page.locator('#cn-action-library');
    const toggle = page.getByTestId('cn-action-library-toggle');
    const row = id => page.locator(`[data-testid="workbench-timeline-row"][data-lane-id="${id}"]`);
    const ownRow = row('actor-101010'), allyRow = row('actor-102001');
    const petRow = row('kibo-actor-101010'), allyPet = row('kibo-actor-102001');
    await page.getByTestId('workbench-cn-character').selectOption('hero:101010');
    await expect(page.getByTestId('workbench-controlled-actor-readout')).toContainText('前台 · 涂山小玉');
    await page.getByRole('combobox',{name:'队伍位置 1奇波'}).selectOption('500005');
    await page.getByTestId('workbench-cn-character-1').selectOption('hero:102001');
    await page.getByRole('combobox',{name:'队伍位置 2奇波'}).selectOption('500006');
    await owner.click();
    const skill = entries(page,10101012);
    await skill.click(); await ready(page);
    await ally.click();
    await ownRow.getByTestId('workbench-timeline-action').first().click();
    await expect(library.getByRole('heading')).toHaveText('涂山小玉');
    await toggle.click();
    await allyRow.click({ position: { x: 15, y: 10 } });
    await expect(ally).toHaveAttribute('aria-pressed','true');
    await expect(toggle).toHaveAttribute('aria-expanded','false');
    await owner.click();
    await expect(library).toBeVisible();
    await expect(owner).toHaveAttribute('aria-pressed','true');
    await page.getByRole('button',{name:'删除所选动作'}).click();
    await expect(blocks(page)).toHaveCount(0);

    const duration = Number(await page.getByTestId('workbench-timeline-grid-preview').getAttribute('data-duration-ms'));
    async function grabEntry(entry) {
      await entry.scrollIntoViewIfNeeded();
      const bounds = await entry.boundingBox();
      await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
      await page.mouse.down();
    }
    async function hoverRow(lane, ms) {
      const bounds = await lane.boundingBox();
      await page.mouse.move(bounds.x + ms / duration * bounds.width, bounds.y + bounds.height / 2);
    }
    const hint = page.getByTestId('cn-drag-feedback');
    const time = page.getByTestId('cn-library-drop-time');
    await grabEntry(skill);
    const viewport = await page.getByTestId('workbench-timeline-viewport').boundingBox();
    const ownBounds = await ownRow.boundingBox();
    await page.mouse.move(viewport.x + viewport.width - 5, ownBounds.y + ownBounds.height / 2);
    await expect(time.locator('span')).toBeVisible();
    const edgeLabel = await time.locator('span').boundingBox();
    expect(edgeLabel.x + edgeLabel.width).toBeLessThanOrEqual(viewport.x + viewport.width);
    await hoverRow(ownRow,1200);
    await expect(ownRow.getByTestId('cn-library-drop-time')).toBeVisible();
    await expect(hint).toHaveAttribute('data-status','ready',{timeout:30000});
    await hoverRow(allyRow,1200);
    await expect(hint).toHaveAttribute('data-status','wrong-lane');
    await expect(hint).toContainText('涂山小玉的角色轴');
    await expect(allyRow).toHaveAttribute('data-library-drop-target','false');
    await expect(page.locator('.cn-preview-insert')).toHaveCount(0);
    await expect(time).toHaveCount(0);
    await page.screenshot({path:info.outputPath('wrong-role.png')});
    await page.mouse.up(); await expect(blocks(page)).toHaveCount(0);

    const pet = library.locator('[data-action-kind="pet-command"]');
    await grabEntry(pet);
    await hoverRow(ownRow,600);
    await expect(hint).toContainText('涂山小玉的奇波轴');
    await hoverRow(allyPet,600);
    await expect(allyPet).toHaveAttribute('data-library-drop-target','false');
    await hoverRow(petRow,600);
    await expect(petRow.getByTestId('cn-library-drop-time')).toBeVisible();
    const dropMs = Number(await time.getAttribute('data-start-ms'));
    expect(dropMs % 20).toBe(0);
    expect(Math.abs(dropMs-600)).toBeLessThanOrEqual(20);
    await page.screenshot({path:info.outputPath('pet-drop.png')});
    await page.mouse.up(); await ready(page);
    await expect(petRow.locator('[data-action-kind="pet-command"],[data-action-type="kiboEvent"]').first()).toBeAttached();
    await page.getByTestId('workbench-save-draft').click(); await page.reload(); await ready(page);
    const saved = await exportProject(page);
    expect(saved.actionDrafts).toHaveLength(1);
    expect(saved.actionDrafts[0]).toMatchObject({actorCharacterId:101010,startMs:dropMs});
    expect(errors).toEqual([]);
  });
}

test('[selection-editing] repeats all selected inputs, retimes the group and saves the focused field', async ({page}, info) => {
  const errors = observe(page);
  await empty(page);
  test.skip(!await publicBeta(page), '公测六轴');
  await page.getByTestId('workbench-cn-character-1').selectOption('hero:102001');
  await page.getByRole('button', {name:'涂山小玉',exact:true}).click();
  await entries(page,10101001).click();
  await ready(page);
  const starts = await times(page);
  expect(starts).toHaveLength(5);
  const selection = page.locator('[data-testid="workbench-timeline-action"][data-selected="true"]');
  await page.keyboard.press('Control+d');
  await expect(blocks(page)).toHaveCount(10);
  await ready(page);
  await expect(selection).toHaveCount(5);
  const all = await times(page);
  const offsets = starts.map(start => start - starts[0]);
  expect(all.slice(5).map(start => start - all[5])).toEqual(offsets);
  await page.keyboard.press('Control+z');
  await ready(page);
  expect(await times(page)).toEqual(starts);
  await expect(selection).toHaveCount(5);
  await page.keyboard.press('Control+Shift+z');
  await ready(page);
  expect(await times(page)).toEqual(all);
  await expect(selection).toHaveCount(5);
  const field = page.getByRole('spinbutton',{name:'整组起点 (ms)'});
  const groupStart = all[5] + 1000;
  await field.fill(String(groupStart));
  await field.press('Control+s');
  await expect(page.getByTestId('workbench-draft-status')).toHaveText('已保存草稿');
  await expect(field).toBeFocused();
  const saved = [...starts, ...offsets.map(offset => groupStart + offset)];
  expect(await times(page)).toEqual(saved);
  await page.keyboard.press('Tab');
  await page.getByTestId('workbench-undo-edit').click();
  await ready(page);
  expect(await times(page)).toEqual(all);
  await page.reload(); await ready(page);
  expect(await times(page)).toEqual(saved);
  await expect(page.getByTestId('workbench-cn-character-1')).toHaveValue('hero:102001');
  await expect(page.getByTestId('workbench-action-batch-summary')).toHaveCount(2);
  await info.attach('five-hit-duplicate-and-save',{body:JSON.stringify({starts,beforeRetime:all,restored:saved}),contentType:'application/json'});
  expect(errors).toEqual([]);
});

test('[selection-editing] repeats a noncontiguous selection without copying the inputs between it', async ({page}) => {
  await empty(page); test.skip(!await publicBeta(page), '公测六轴');
  await entries(page,10101001).click(); await ready(page);
  const original = await times(page);
  await blocks(page).first().click();
  await blocks(page).nth(2).click({modifiers:['Control']});
  const repeats = page.getByRole('button',{name:'重复所选动作'});
  await repeats.click(); await ready(page);
  await expect(blocks(page)).toHaveCount(7);
  const selected = page.locator('[data-testid="workbench-timeline-action"][data-selected="true"]');
  await expect(selected).toHaveCount(2);
  const copy = await selected.evaluateAll(nodes=>nodes.map(el=>Number(el.dataset.startMs)));
  expect(copy[1]-copy[0]).toBe(original[2]-original[0]);
  const field = page.getByRole('spinbutton',{name:'整组起点 (ms)'});
  await expect(field).toHaveValue(String(copy[0]));
  await field.fill(String(copy[0]+200)); await field.press('Tab'); await ready(page);
  expect(await times(page)).toEqual([...original,copy[0]+200,copy[1]+200]);
  await page.getByRole('button',{name:'删除所选动作'}).click();
  await ready(page); expect(await times(page)).toEqual(original);
});

for (const width of [1440,390]) {
  test(`[selection-editing] locates the blocked teammate and clears the warning after a real foreground change at ${width}px`, async ({page},info) => {
    const errors=observe(page);
    await page.setViewportSize({width,height:width===390?844:900});
    await page.goto('/#/workbench');
    test.skip(!await publicBeta(page), '公测六轴');
    await page.getByTestId('workbench-cn-character').selectOption('hero:101010');
    await page.getByTestId('workbench-cn-character-2').selectOption('hero:102001');
    await page.getByRole('button',{name:'莉莉',exact:true}).click();
    await page.locator('#cn-action-library [data-action-kind="star-skill"]').click();
    const issues = page.getByTestId('cn-axis-issues');
    const jump = issues.getByTestId('cn-locate-conflict');
    const problem = page.locator('[data-testid="workbench-timeline-action"][data-lane-id="actor-102001"]');
    await expect(issues).toContainText(/莉莉.*星鸣技.*0\.00 秒/);
    await expect(issues).toContainText('前台窗口');
    const marker=page.getByRole('button',{name:/0\.00 秒.*星鸣技.*前台窗口/});
    await expect(marker).toBeInViewport();
    const blockWidth=(await problem.boundingBox()).width;
    const markerWidth=(await marker.boundingBox()).width;
    expect(blockWidth).toBeLessThanOrEqual(1);
    expect(markerWidth).toBeGreaterThanOrEqual(20);
    await expect(problem).toHaveAttribute('data-preview-conflict','true');
    await page.getByRole('button',{name:'涂山小玉',exact:true}).click();
    await jump.click();
    await expect(page.locator('#cn-action-library').getByRole('heading')).toHaveText('莉莉');
    await expect(problem).toHaveAttribute('data-selected','true');
    await expect(issues).toBeInViewport();
    const viewport = page.getByTestId('workbench-timeline-viewport');
    const v = await viewport.boundingBox();
    await page.mouse.move(v.x+v.width*0.65,v.y+25);
    await page.keyboard.down('Shift'); await page.mouse.wheel(0,560); await page.keyboard.up('Shift');
    await expect.poll(()=>viewport.evaluate(el=>el.scrollLeft)).toBeGreaterThan(100);
    await jump.click();
    await expect.poll(()=>viewport.evaluate(el=>el.scrollLeft)).toBe(0);
    await page.screenshot({path:info.outputPath('foreground-conflict.png')});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
    await page.getByTestId('cn-workbench-switch').click();
    await page.getByTestId('cn-team-initial-actor').selectOption('102001');
    await page.getByTestId('cn-workbench-close-inspector').click(); await ready(page);
    await expect(issues).toHaveCount(0);
    await expect(problem).toHaveAttribute('data-preview-conflict','false');
    await page.getByTestId('workbench-undo-edit').click();
    await expect(issues).toContainText('前台窗口');
    expect(errors).toEqual([]);
  });
}

test('[selection-editing] cycles between individual rejected companion commands in time order', async ({page},info) => {
  const errors=observe(page);
  await empty(page); test.skip(!await publicBeta(page), '公测六轴');
  await page.getByRole('combobox',{name:'队伍位置 1奇波'}).selectOption('500005');
  await page.getByRole('button',{name:/火灵仔/}).first().click();
  const energy = page.getByTestId('cn-pet-initial-sp');
  await energy.fill('0'); await energy.press('Tab');
  await page.getByTestId('cn-workbench-close-inspector').click();
  const command = page.locator('#cn-action-library [data-action-kind="pet-command"]');
  await command.click(); await ready(page);
  await command.click(); await ready(page);
  const field = page.getByTestId('cn-planning-start-ms');
  await field.fill('6000'); await field.press('Tab'); await ready(page);
  const issues=page.getByTestId('cn-axis-issues');
  const jump=issues.getByTestId('cn-locate-conflict');
  const rejected=page.locator('[data-testid="workbench-timeline-action"][data-preview-conflict="true"]');
  await expect(rejected).toHaveCount(2);
  const ids = await rejected.evaluateAll(nodes=>nodes.map(el=>el.dataset.actionId));
  const selected = rejected.and(page.locator('[data-selected="true"]'));
  for (const [index,start] of [[0,0],[1,6000],[0,0]]) {
    await jump.click();
    await expect(selected).toHaveAttribute('data-action-id',ids[index]);
    await expect(field).toHaveValue(String(start));
    await expect(issues).toContainText(`${index+1}/2`);
    await expect(issues).toContainText('奇波能量未满');
    await expect(issues).toContainText('火灵仔');
    await expect(issues).not.toContainText(ids[index]);
  }
  await page.screenshot({path:info.outputPath('two-pet-conflicts.png')});
  await page.getByRole('button',{name:'删除所选动作'}).click();
  await ready(page); await expect(rejected).toHaveCount(1);
  await jump.click(); await expect(selected).toHaveAttribute('data-action-id',ids[1]);
  await page.getByRole('button',{name:'删除所选动作'}).click();
  await expect(issues).toHaveCount(0);
  await page.getByTestId('workbench-undo-edit').click(); await ready(page);
  await expect(rejected).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('[selection-editing] shifts a hero input and its companion command together and restores their two lanes',async ({page})=>{
  const errors=observe(page);
  await empty(page); test.skip(!await publicBeta(page), '公测六轴');
  await page.getByRole('combobox',{name:'队伍位置 1奇波'}).selectOption('500005');
  await page.getByRole('button',{name:/火灵仔/}).first().click();
  const energy=page.getByTestId('cn-pet-initial-sp');
  await energy.fill('0'); await energy.press('Tab');
  await page.getByTestId('cn-workbench-close-inspector').click();
  await entries(page,10101012).click(); await ready(page);
  await page.locator('#cn-action-library [data-action-kind="pet-command"]').click(); await ready(page);
  const field=page.getByTestId('cn-planning-start-ms');
  await field.fill('1400'); await field.press('Tab'); await ready(page);
  const hero=page.locator('[data-testid="workbench-timeline-action"][data-skill-id="10101012"][data-lane-id="actor-101010"]');
  const petRow=page.locator('[data-testid="workbench-timeline-row"][data-lane-id="kibo-actor-101010"]');
  const pet=petRow.locator('[data-testid="workbench-timeline-action"][data-source-triggered-fragment="false"]');
  await hero.click();
  await petRow.getByTestId('cn-conflict-marker').click({modifiers:['Control']});
  await expect(hero).toHaveAttribute('data-selected','true');
  await expect(pet).toHaveAttribute('data-selected','true');
  await page.getByRole('spinbutton',{name:'整组起点 (ms)'}).fill('800');
  await field.press('Control+s'); await ready(page);
  await page.reload(); await ready(page);
  await expect(hero).toHaveAttribute('data-start-ms','800');
  await expect(pet).toHaveAttribute('data-start-ms','2200');
  expect(errors).toEqual([]);
});

test.describe('窄屏动作冲突', () => {
  test.use({hasTouch:true,isMobile:true,viewport:{width:390,height:844}});
  test('[selection-editing] taps a shared warning at zero occupancy to select each input',async ({page},info) => {
    const errors=observe(page);
    await page.goto('/#/workbench'); test.skip(!await publicBeta(page), '公测六轴');
    await page.getByTestId('workbench-cn-character').selectOption('hero:101010');
    await page.getByTestId('workbench-cn-character-1').selectOption('hero:102001');
    await page.getByRole('button',{name:'莉莉',exact:true}).tap();
    const library=page.locator('#cn-action-library');
    await library.locator('[data-action-kind="star-skill"]').tap();
    await library.locator('[data-action-kind="charged-attack"]').tap();
    const field=page.getByTestId('cn-planning-start-ms');
    await field.fill('0'); await field.press('Tab');
    const row=page.locator('[data-testid="workbench-timeline-row"][data-lane-id="actor-102001"]');
    const markers=row.getByTestId('cn-conflict-marker');
    await expect(markers).toHaveCount(1);
    await expect(markers).toHaveText('!2');
    const inputs=row.getByTestId('workbench-timeline-action');
    await expect(inputs).toHaveCount(2);
    const ids=await inputs.evaluateAll(nodes=>nodes.map(el=>el.dataset.actionId));
    const selected=inputs.and(page.locator('[data-selected="true"]'));
    await markers.tap(); await expect(selected).toHaveAttribute('data-action-id',ids[0]);
    await markers.tap(); await expect(selected).toHaveAttribute('data-action-id',ids[1]);
    const remove=page.getByRole('button',{name:'删除所选动作'});
    const [timeBox,removeBox]=await Promise.all([field.boundingBox(),remove.boundingBox()]);
    expect(Math.abs((timeBox.y+timeBox.height/2)-(removeBox.y+removeBox.height/2))).toBeLessThan(8);
    await page.screenshot({path:info.outputPath('same-time-tap.png')});
    await remove.tap();
    await expect(markers).toHaveText('!');
    await markers.tap(); await expect(selected).toHaveAttribute('data-action-id',ids[0]);
    expect(errors).toEqual([]);
  });
});

test('[lane-editing-scroll] the held marker follows horizontal scrolling and anchored zoom before release', async ({page}, info) => {
  await page.setViewportSize({width:1440,height:900}); await page.goto('/#/workbench');
  test.skip(!await publicBeta(page),'公测六轴');
  await page.getByTestId('workbench-cn-character').selectOption('hero:101010');
  const btn=await entries(page,10101012).boundingBox();
  const lane=page.locator('[data-testid="workbench-timeline-row"][data-lane-id="actor-101010"]');
  const box=await lane.boundingBox(), x=box.x+190, y=box.y+box.height/2;
  const viewport=page.getByTestId('workbench-timeline-viewport');
  const marker=page.getByTestId('cn-library-drop-time');
  const readTime=async()=>Number(await marker.getAttribute('data-start-ms'));
  await page.mouse.move(btn.x+btn.width/2,btn.y+btn.height/2); await page.mouse.down();
  await page.mouse.move(x,y,{steps:8});
  await expect(marker).toBeVisible();
  const before=await readTime();
  await page.keyboard.down('Shift'); await page.mouse.wheel(0,270); await page.keyboard.up('Shift');
  await expect.poll(()=>viewport.evaluate(el=>el.scrollLeft)).toBeGreaterThan(200);
  await expect.poll(readTime).toBeGreaterThan(before+1500);
  const scrolled=await readTime();
  const zoom=page.getByTestId('workbench-timeline-zoom-input');
  const oldZoom=await zoom.inputValue();
  await page.keyboard.down('Control'); await page.mouse.wheel(0,-100); await page.keyboard.up('Control');
  await expect(zoom).not.toHaveValue(oldZoom);
  await expect.poll(async()=>Math.abs((await readTime())-scrolled)).toBeLessThanOrEqual(20);
  const finalTime=await readTime();
  await page.mouse.up(); await ready(page);
  const placed=lane.getByTestId('workbench-timeline-action').first();
  await expect(placed).toHaveAttribute('data-start-ms',String(finalTime));
  await info.attach('held-drop-times',{body:JSON.stringify({beforeMs:before,afterScrollMs:scrolled,
    afterZoomMs:finalTime,committedMs:Number(await placed.getAttribute('data-start-ms'))}),contentType:'application/json'});
});

test('[lane-editing-switch] a switch drops on its destination and previews from the current foreground', async ({page}) => {
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/#/workbench');
  test.skip(!await publicBeta(page), '公测六轴');
  await page.getByTestId('workbench-cn-character').selectOption('hero:101010');
  await page.getByTestId('workbench-cn-character-1').selectOption('hero:102001');
  await page.getByRole('button',{name:'涂山小玉',exact:true}).click();
  await entries(page,10101012).click(); await ready(page);
  await page.getByTestId('workbench-timeline-zoom-input').fill('1');
  const switches=page.getByTestId('workbench-add-switch-action');
  const duration=Number(await page.getByTestId('workbench-timeline-grid-preview').getAttribute('data-duration-ms'));
  for (const [source,target,ms] of [[101010,102001,6000],[102001,101010,15000]]) {
    const row=page.locator(`[data-testid="workbench-timeline-row"][data-lane-id="actor-${target}"]`);
    const button=await switches.boundingBox(), track=await row.boundingBox();
    await page.mouse.move(button.x+button.width/2,button.y+button.height/2); await page.mouse.down();
    await page.mouse.move(track.x+track.width*ms/duration,track.y+track.height/2,{steps:5});
    await expect(row.getByTestId('cn-library-drop-time')).toBeVisible();
    const ghost=page.locator('[data-switch-event][data-action-id="cn-drag-switch"]');
    await expect(ghost).toHaveAttribute('data-lane-id',`actor-${source}`);
    const start=await ghost.getAttribute('data-start-ms');
    await page.mouse.up(); await ready(page);
    const saved=page.locator(`[data-switch-event][data-target-character-id="${target}"][data-start-ms="${start}"]`);
    await expect(saved).toHaveAttribute('data-lane-id',`actor-${source}`);
  }
  const saved=await exportProject(page);
  expect(saved.actionDrafts.filter(action=>action.type==='switch').map(action=>[action.actorCharacterId,action.targetCharacterId]))
    .toEqual([[101010,102001],[102001,101010]]);
});

test('[lane-editing-cancel] returning to the source or pressing Esc leaves the next click and keyboard input usable', async ({page}) => {
  await page.goto('/#/workbench');
  test.skip(!await publicBeta(page), '公测六轴');
  await page.getByTestId('workbench-cn-character').selectOption('hero:101010');
  const skill=entries(page,10101012);
  const button=await skill.boundingBox();
  const row=await page.locator('[data-testid="workbench-timeline-row"][data-lane-id="actor-101010"]').boundingBox();
  const x=button.x+button.width/2, y=button.y+button.height/2;
  for (const escape of [false,true]) {
    await page.mouse.move(x,y); await page.mouse.down();
    await page.mouse.move(row.x+80,row.y+row.height/2,{steps:6});
    await expect(page.getByTestId('cn-library-drop-time')).toBeVisible();
    if (escape) await page.keyboard.press('Escape');
    await page.mouse.move(x,y,{steps:6}); await page.mouse.up();
    await expect(blocks(page)).toHaveCount(0);
  }
  await skill.click(); await ready(page);
  await expect(blocks(page)).toHaveCount(1);
  await page.getByRole('button',{name:'删除所选动作'}).click();
  await skill.focus(); await page.keyboard.press('Enter'); await ready(page);
  await expect(blocks(page)).toHaveCount(1);
});

for (const width of [1440, 390]) {
  test(`[six-lanes] fills all slots and edits a sparse team from its portraits at ${width}px`, async ({ page }, info) => {
    const errors = observe(page);
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto('/#/workbench');
    test.skip(!await publicBeta(page), '公测六轴');
    const labels = page.getByTestId('workbench-timeline-lane-label');
    const rows = page.getByTestId('workbench-timeline-row');
    const role = position => labels.nth(2 * (position - 1)).getByRole('combobox');
    const pet = position => labels.nth(2 * position - 1).getByRole('combobox');
    await expect(rows).toHaveCount(6);
    await expect(labels).toHaveCount(6);
    await expect(blocks(page)).toHaveCount(0);
    await expect(page.getByRole('group', { name: '出战队伍' })).toHaveCount(0);
    await expect(page.getByRole('tab', { selected: true })).toHaveText('方案 1');
    const slotIds = await rows.evaluateAll(items => items.map(row => row.dataset.teamSlotId));
    expect(slotIds).toEqual(['team-slot-1','team-slot-1','team-slot-2','team-slot-2','team-slot-3','team-slot-3']);
    for (let i = 1; i <= 3; i++) {
      await expect(role(i)).toHaveValue('');
      await expect(pet(i)).toBeDisabled();
    }
    const geometry = () => rows.evaluateAll(items => {
      const shell = items[0].closest('.timeline-shell').getBoundingClientRect();
      const header = [...document.querySelectorAll('[data-testid="workbench-timeline-lane-label"]')];
      return {
        bottomGap: shell.bottom - items.at(-1).getBoundingClientRect().bottom,
        height: shell.height,
        topDeltas: items.map((row,i) => Math.abs(row.getBoundingClientRect().top - header[i].getBoundingClientRect().top)),
      };
    });
    await expect.poll(async () => (await geometry()).bottomGap).toBeLessThan(55);
    const bounds = await geometry();
    expect(bounds.bottomGap).toBeGreaterThanOrEqual(0);
    expect(Math.max(...bounds.topDeltas)).toBeLessThan(2);
    await expect(role(3)).toBeInViewport({ ratio: 1 });
    await expect(pet(3)).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: info.outputPath('empty-six-lanes.png') });

    // Start on the portrait using a real click and native keyboard selection.
    const firstHero = await role(3).locator('option').nth(1).getAttribute('value');
    await labels.nth(4).getByTestId('workbench-direct-character-picker').click();
    await expect(role(3)).toBeFocused();
    await page.keyboard.press('Home');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(role(3)).toHaveValue(firstHero);
    await role(3).selectOption('hero:101010');
    await expect(labels.nth(4)).toHaveAttribute('data-lane-id','actor-101010');
    await expect(role(1).locator('option[value="hero:101010"]')).toBeDisabled();
    await expect(pet(3)).toBeEnabled();
    await pet(3).click();
    await page.keyboard.press('Escape');
    await expect(pet(3)).toBeFocused();
    await pet(3).selectOption('500005');
    await expect(labels.nth(5)).toContainText('火灵仔');
    await expect.poll(() => labels.nth(5).locator('.lane-kibo-icon img').evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
    await role(1).selectOption('hero:102001');
    await expect(pet(1)).toHaveValue('');
    await role(1).selectOption('');
    await expect(rows.nth(0)).toHaveAttribute('data-editable','false');
    await expect(rows.nth(4)).toHaveAttribute('data-lane-id','actor-101010');
    const entry = entries(page,10101012);
    const from = await entry.boundingBox();
    const vacantRow = await rows.nth(0).boundingBox();
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(vacantRow.x + 24, vacantRow.y + vacantRow.height / 2, { steps: 8 });
    await page.mouse.up();
    await expect(blocks(page)).toHaveCount(0);
    await entries(page,10101012).click();
    await ready(page);
    await expect(rows.nth(4).getByTestId('workbench-timeline-action')).toHaveCount(1);
    await role(3).selectOption('hero:102001');
    await expect(role(3)).toHaveValue('hero:101010');
    await expect(pet(3)).toHaveValue('500005');
    await page.getByTestId('workbench-save-draft').click();
    await page.reload();
    await ready(page);
    await expect(role(1)).toHaveValue('');
    await expect(role(2)).toHaveValue('');
    await expect(role(3)).toHaveValue('hero:101010');
    await expect(pet(3)).toHaveValue('500005');
    await expect(rows.nth(4).getByTestId('workbench-timeline-action')).toHaveCount(1);
    const saved = await exportProject(page);
    expect(saved.teamSlots.map(slot => slot.characterId)).toEqual([null, null, 101010]);
    expect(saved.actionDrafts.map(action => action.actorCharacterId)).toEqual([101010]);
    await page.getByTestId('workbench-scenario-add').click();
    await expect(rows).toHaveCount(6);
    await expect(role(3)).toHaveValue('');
    await expect(blocks(page)).toHaveCount(0);
    await page.getByTestId('workbench-scenario-tab').first().click();
    await expect(role(3)).toHaveValue('hero:101010');
    await expect(pet(3)).toHaveValue('500005');
    await expect(blocks(page)).toHaveCount(1);
    await page.screenshot({ path: info.outputPath('sparse-team.png') });
    expect(errors).toEqual([]);
  });
}

test('[six-lanes-switch] preserves the two occupied slots referenced by a switch', async ({ page }) => {
  await page.goto('/#/workbench');
  test.skip(!await publicBeta(page), '公测六轴');
  const second = page.getByRole('combobox',{name:'队伍位置 2角色'});
  const third = page.getByRole('combobox',{name:'队伍位置 3角色'});
  await second.selectOption('hero:101010');
  await third.selectOption('hero:102001');
  const switches = page.getByTestId('cn-workbench-switch');
  await switches.click();
  await expect(page.getByTestId('cn-team-initial-actor')).toHaveValue('101010');
  await page.getByTestId('cn-team-add-switch').click();
  await expect(page.getByRole('combobox',{name:'队伍切人目标'})).toHaveValue('102001');
  await page.getByTestId('cn-workbench-close-inspector').click();
  await third.selectOption('');
  await expect(third).toHaveValue('hero:102001');
  await second.selectOption('hero:103002');
  await expect(second).toHaveValue('hero:101010');
  await switches.click();
  await page.getByRole('button',{name:'移除队伍切人'}).click();
  await page.getByTestId('cn-workbench-close-inspector').click();
  await third.selectOption('hero:103002');
  await expect(third).toHaveValue('hero:103002');
  await expect(page.getByTestId('workbench-timeline-row')).toHaveCount(6);
});

for (const width of [1440, 1024, 390]) {
  test(`[compact-workbench] configures and edits in one view at ${width}px`, async ({ page }, info) => {
    const errors = observe(page);
    const height = width === 390 ? 844 : 900;
    await page.setViewportSize({ width, height });
    await empty(page);
    test.skip(!await publicBeta(page), '公测紧凑工作台');

    await page.getByTestId('workbench-cn-character-1').selectOption('hero:102001');
    await page.getByTestId('workbench-cn-character-2').selectOption('hero:103002');
    const team = page.getByTestId('workbench-cn-character');
    const library = page.locator('#cn-action-library');
    const ruler = page.getByTestId('workbench-timeline-scale-viewport');
    const firstActor = page.locator('[data-testid="workbench-timeline-lane-label"][data-lane-id="actor-101010"]');
    const firstPet = page.locator('[data-testid="workbench-timeline-lane-label"][data-lane-id="kibo-actor-101010"]');
    const close = page.getByTestId('cn-workbench-close-inspector');
    await firstActor.getByRole('button', { name: '涂山小玉', exact: true }).click();
    await expect(library.getByRole('heading')).toHaveText('涂山小玉');
    const rects = await Promise.all([team, library, ruler].map(locator => locator.boundingBox()));
    for (const rect of rects) {
      expect(rect.y).toBeGreaterThanOrEqual(0);
      expect(rect.y + rect.height).toBeLessThan(height);
    }
    expect(rects[2].y).toBeLessThan(width === 390 ? 395 : 205);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await info.attach('first-screen-measurements', {
      body: JSON.stringify({ viewport: { width, height }, team: rects[0], library: rects[1], ruler: rects[2] }),
      contentType: 'application/json',
    });

    await firstActor.getByTestId('cn-lane-build').click();
    await page.getByTestId('cn-use-cultivation').check();
    await page.getByTestId('cn-grade').selectOption('1');
    await expect(page.getByTestId('cn-workbench-inspector')).toContainText('涂山小玉 · 培养与配装');
    await close.click();
    await page.getByTestId('cn-workbench-target').click();
    await page.getByTestId('cn-target-enemy-filter').fill('角斗蜥');
    await page.getByTestId('cn-target-enemy').selectOption('310007');
    await expect(page.getByTestId('cn-workbench-target')).toContainText('角斗蜥');
    await expect(page.getByTestId('cn-reference-hp')).toBeDisabled();
    await page.screenshot({ path: info.outputPath('target.png') });
    await close.click();

    await firstPet.getByTestId('workbench-direct-kibo-picker').click();
    await page.getByTestId('cn-pet-select').selectOption('500005');
    await close.click();
    await expect(firstPet).toContainText('火灵仔');
    await libraryDrag(page, 400);
    await page.mouse.up();
    await ready(page);
    const chain = await times(page);
    expect(chain.length).toBeGreaterThan(1);
    expect(Math.abs(chain[0] - 400)).toBeLessThanOrEqual(20);
    await expect(page.getByTestId('cn-planning-start-ms')).toBeInViewport();

    await team.selectOption('hero:108001');
    await expect(team).toHaveValue('hero:101010');
    await expect(page.getByRole('status').filter({ hasText: '请先移除该角色的动作' })).toBeVisible();
    await page.getByTestId('workbench-save-draft').click();
    await page.reload();
    await ready(page);
    expect(await times(page)).toEqual(chain);
    await expect(firstPet).toContainText('火灵仔');
    await expect(page.getByTestId('cn-workbench-target')).toContainText('角斗蜥');
    await firstActor.getByTestId('cn-lane-build').click();
    await expect(page.getByTestId('cn-grade')).toHaveValue('1');
    await close.click();
    await page.screenshot({ path: info.outputPath('workbench.png') });
    expect(errors).toEqual([]);
  });
}

test.describe('触屏排轴', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test('[compact-touch] drops and moves a combo using touch events', async ({ page }) => {
    await empty(page);
    test.skip(!await publicBeta(page), '公测紧凑工作台');
    const cdp = await page.context().newCDPSession(page);
    const drag = async (from, to) => {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...from, id: 1 }] });
      for (let step = 1; step <= 10; step++) {
        const x = from.x + (to.x - from.x) * step / 10;
        const y = from.y + (to.y - from.y) * step / 10;
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y, id: 1 }] });
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
    const source = await entries(page, 10101001).boundingBox();
    const row = await page.locator('[data-testid="workbench-timeline-row"][data-lane-id="actor-101010"]').boundingBox();
    const duration = Number(await page.getByTestId('workbench-timeline-grid-preview').getAttribute('data-duration-ms'));
    const pixelsPerMs = row.width / duration;
    await drag({ x: source.x + source.width / 2, y: source.y + source.height / 2 },
      { x: row.x + 500 * pixelsPerMs, y: row.y + row.height / 2 });
    await ready(page);
    const starts = await times(page);
    expect(starts.length).toBe(5);
    expect(Math.abs(starts[0] - 500)).toBeLessThanOrEqual(20);

    const block = await blocks(page).first().boundingBox();
    const from = { x: block.x + block.width / 2, y: block.y + block.height / 2 };
    await drag(from, { x: from.x + 400 * pixelsPerMs, y: from.y });
    await ready(page);
    expect(await times(page)).toEqual(starts.map(start => start + 400));
  });
});

for(const width of [1440,390]){
  test(`[cn-timeline-review] selects actual receipts, invalidates them on edit and reopens ${width}`,async({page},info)=>{
    await page.addInitScript(()=>{
      const Native=window.Worker;
      window.Worker=class extends Native{
        constructor(...args){
          super(...args);
          this.addEventListener('message',({data})=>{
            if(data.report?.timelineReview)window.__reviewNativePets=data.report.nativePets?.instances;
          });
        }
      };
    });
    const errors=observe(page);await page.setViewportSize({width,height:1100});await empty(page);
    test.skip(!await publicBeta(page),'公测工作台复盘');
    await entries(page,10101012).click();await ready(page);
    const toggle=page.getByTestId('cn-timeline-review-toggle');
    const hit=page.getByTestId('cn-timeline-review-hit').first();
    const detail=page.getByTestId('cn-timeline-review-detail');
    const closeDetail=detail.getByRole('button',{name:'关闭复盘详情'});
    await toggle.click();
    await expect(toggle).toHaveText('收起复盘',{timeout:30000});
    await expect(page.getByTestId('cn-combat-report')).toHaveCount(0);
    const earliestHit=Number(await hit.getAttribute('data-time-ms'));
    await hit.click();
    await expect(detail).toContainText('涂山小玉');
    await expect(detail).toContainText('实际减少');
    await detail.getByTestId('cn-timeline-review-locate').click();
    await expect(blocks(page).first()).toHaveAttribute('data-selected','true');

    const buff=page.locator('[data-testid="workbench-timeline-effect-interval"][data-review-id]').first();
    const layers=page.getByTestId('cn-review-layers-toggle');
    await layers.click();
    await page.getByTestId('cn-review-layer-effects').uncheck();
    await expect(buff).toHaveCount(0);
    await expect(hit).toHaveCount(1);
    await page.getByTestId('cn-review-layer-effects').check();
    await layers.click();
    await buff.click();await expect(detail).toContainText('层数');await closeDetail.click();
    const cooldown=page.locator('[data-testid="workbench-timeline-cooldown-window"][data-skill-id="10101012"]');
    await expect(cooldown).toHaveAttribute('data-end-ms','16020');
    await cooldown.click();await expect(detail).toContainText('基础冷却');await closeDetail.click();
    for(const metric of ['enemyHpDamage','enemyToughnessDamage','selfEnergyChange']){
      await expect(page.locator(`[data-testid="workbench-timeline-state-curve"][data-track-key="${metric}"]`)).toHaveCount(1);
    }
    const hp=page.locator('[data-testid="workbench-timeline-state-curve"][data-track-key="enemyHpDamage"]');
    await hp.getByTestId('workbench-timeline-state-curve-node').last().click();
    await expect(detail).toContainText('生命');await closeDetail.click();
    await page.getByTestId('workbench-timeline-grid-preview').screenshot({path:info.outputPath('review.png')});

    const hold=await grab(page);
    await hold.move(400);
    await expect(hit).toHaveCount(1);
    await page.mouse.up();
    await expect(page.getByTestId('cn-timeline-review-status')).toContainText('当前轴待复盘');
    await expect(hit).toHaveCount(0);await ready(page);await toggle.click();
    const [newStart]=await times(page);
    expect(Math.abs(newStart-400)).toBeLessThanOrEqual(20);
    await expect(toggle).toHaveText('收起复盘',{timeout:30000});
    await expect(hit).toHaveAttribute('data-time-ms',String(earliestHit+newStart));
    await expect(cooldown).toHaveAttribute('data-end-ms',String(16020+newStart));
    await page.getByTestId('workbench-save-draft').click();await page.reload();await ready(page);
    await toggle.click();await expect(cooldown).toHaveAttribute('data-end-ms',String(16020+newStart),{timeout:30000});
    if (width === 1440) {
      await page.getByTestId('workbench-direct-kibo-picker').first().click();
      await page.getByTestId('cn-pet-select').selectOption('500005');
      await page.getByTestId('cn-workbench-close-inspector').click();
      await ready(page);
      await page.getByTestId('workbench-skill-entry').filter({hasText:'奇波指挥'}).click();
      await ready(page);await toggle.click();
      const petEnergy=page.locator('[data-testid="workbench-timeline-state-curve"][data-track-key="kiboEnergyChange"]');
      await expect(petEnergy).toHaveAttribute('data-initial-value','100',{timeout:30000});
      const pets=await page.evaluate(()=>window.__reviewNativePets);
      await expect(petEnergy).toHaveAttribute('data-current-value',String(pets.find(pet=>pet.petId===500005).remainingSp));
      await petEnergy.getByTestId('workbench-timeline-state-curve-node').first().click();
      await expect(detail).toContainText('奇波消耗能量');await expect(detail).toContainText('100 → 0');
      await closeDetail.click();
      const petCooldown=page.locator('[data-testid="workbench-timeline-cooldown-window"][data-owner-kind="kibo"]').first();
      await petCooldown.click({timeout:10000});
      await expect(detail).toContainText('奇波技能冷却');await expect(detail).toContainText('火灵仔');
    }
    expect(errors).toEqual([]);
  });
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
    if(width===1440 && await publicBeta(page)) await page.keyboard.press('Control+s');
    else await page.getByTestId('workbench-save-draft').click();
    await ready(page);expect(await skills(page)).toEqual(expected);
    const starts=await times(page);expect(starts.every((t,i)=>i===0||t>starts[i-1])).toBe(true);
    await page.reload();await ready(page);expect(await times(page)).toEqual(starts);expect(await skills(page)).toEqual(expected);expect(errors).toEqual([]);
  });
  test(`[editor-batch-controls] selects moves copies and deletes a combo through the original batch controls ${width}`,async({page})=>{
    const errors=observe(page);await page.setViewportSize({width,height:1100});await empty(page);await entries(page,10101001).click();await ready(page);
    if(await publicBeta(page))await page.getByTestId('cn-scheduled-actions').click();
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
    const errors=observe(page);await page.setViewportSize({width,height:1100});await page.goto('/#/workbench');await sampleMenu(page).waitFor();
    if(await publicBeta(page)) await loadExample(page,'eq');
    await ready(page);
    for(const [id,label,flavor] of [[10101001,'普攻','画扇春'],[10101012,'星鸣技','落花影'],[10101013,'星决技','世间缘']]){
      await expect(entries(page,id).locator('.skill-entry-name')).toHaveText(label);await expect(entries(page,id).getByTestId('workbench-skill-flavor')).toHaveText(flavor);
    }
    await expect(blocks(page).first().locator('strong')).toHaveText(/^(E|星鸣技)$/);await expect(blocks(page).first()).toHaveAttribute('title',/星鸣技.*落花影/);
    if(await publicBeta(page)){
      const menu=page.getByTestId('cn-boss-release');
      await sampleMenu(page).click();
      await menu.getByText('操作与数据来源',{exact:true}).click();
      await expect(menu.locator('.cn-source-info')).toContainText('数据 3217420');
      await sampleMenu(page).click();
    }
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
    await page.getByTestId(await publicBeta(page)?'workbench-open-runtime':'cn-planning-calculate').click();await expect(page.getByTestId('cn-combat-report')).toBeVisible({timeout:30000});
    await page.getByRole('button',{name:/^关闭(?:三测|公测)报告$/}).click();await expect(blocks(page).nth(2)).toHaveAttribute('title',/尾段继续结算/);
    await page.getByTestId('workbench-save-draft').click();await page.reload();await ready(page);expect(await times(page)).toEqual(before);
    await expect(page.getByTestId('cn-action-damage-warning')).toHaveCount(0);expect(errors).toEqual([]);
  });
  test(`[single-lane-interrupt] warns only for missing source damage and clears it after a full-damage handoff ${width}`,async({page},info)=>{
    const errors=observe(page);await page.setViewportSize({width,height:1100});await page.goto('/#/workbench');await sampleMenu(page).waitFor();
    const current=await publicBeta(page);
    if(current){
      await empty(page);
      await entries(page,10101012).click();await ready(page);
      await entries(page,10101013).click();await ready(page);
      await blocks(page).nth(1).click();
      await page.getByTestId('cn-planning-start-ms').fill('600');await page.getByTestId('cn-planning-start-ms').press('Tab');await ready(page);
    }else await ready(page);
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
    await loadEmptyExample(page);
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

async function openCnScoreReport(page) {
  await page.getByTestId('workbench-open-runtime').click();
  const dialog = page.getByTestId('cn-combat-report');
  await expect(dialog.getByTestId('cn-score-dps')).toBeVisible({ timeout: 30000 });
  return dialog;
}

async function closeCnScoreReport(dialog) {
  await dialog.getByRole('button', { name: '关闭公测报告' }).click();
  await expect(dialog).toHaveCount(0);
}

for (const width of [1440,390]) {
  test(`@cn-fixed-boss-score uses the chosen window across timeline lengths ${width}`, async ({page}, info) => {
    const errors = observe(page);
    await page.setViewportSize({width, height: 900});
    await empty(page);
    test.skip(!await publicBeta(page), '公测固定 Boss 战报');
    const duration = page.getByTestId('workbench-timeline-duration-select');
    await duration.selectOption('30000');
    await entries(page,10101001).click();
    await ready(page);
    const starts = await times(page);

    let dialog = await openCnScoreReport(page);
    await expect(dialog.getByTestId('cn-score-dps-window')).toHaveValue('30000');
    await expect(dialog.locator('option[value="60000"]')).toHaveCount(0);
    await expect(dialog.getByTestId('cn-score-window-damage')).toHaveText('4,512');
    await expect(dialog.getByTestId('cn-score-dps')).toHaveText('150.4');
    await expect(dialog.getByTestId('cn-score-kill')).toContainText('剩余生命 95,488');
    await expect(dialog.getByTestId('cn-score-kill-time')).toHaveCount(0);
    await closeCnScoreReport(dialog);

    await duration.selectOption('60000');
    await ready(page);
    dialog = await openCnScoreReport(page);
    await expect(dialog.getByTestId('cn-score-dps')).toHaveText('150.4');
    await dialog.getByTestId('cn-score-dps-window').selectOption('60000');
    await expect(dialog.getByTestId('cn-score-dps')).toHaveText('75.2');
    await expect(dialog.getByTestId('cn-score-window-damage')).toHaveText('4,512');
    await closeCnScoreReport(dialog);
    dialog = await openCnScoreReport(page);
    await expect(dialog.getByTestId('cn-score-dps-window')).toHaveValue('60000');
    await dialog.getByRole('region', { name: '固定 Boss 战斗统计' }).screenshot({ path: info.outputPath('fixed-window.png') });
    expect(await times(page)).toEqual(starts);
    expect(errors).toEqual([]);
  });
}

test('@cn-fixed-boss-score shield and same-tick cutoff use the actual lethal receipt and survive reload', async ({page}, info) => {
  const errors = observe(page);
  await page.addInitScript(() => {
    const OriginalWorker = window.Worker;
    window.Worker = class extends OriginalWorker {
      constructor(...args) {
        super(...args);
        this.addEventListener('message', ({data}) => {
          if(data.report?.fixedBossMetrics) window.cnScoreReport = data.report;
        });
      }
    };
  });
  await empty(page);
  test.skip(!await publicBeta(page), '公测固定 Boss 战报');
  await entries(page,10101001).click();
  await ready(page);
  const openTarget = page.getByTestId('cn-workbench-target');
  const closeTarget = page.getByTestId('cn-workbench-close-inspector');
  await openTarget.click();
  await page.getByTestId('cn-reference-hp').fill('1');
  await closeTarget.click();
  await ready(page);

  async function verifyKill(timeMs, label) {
    const dialog = await openCnScoreReport(page);
    await expect(dialog.getByTestId('cn-score-kill')).toHaveAttribute('data-status', 'killed');
    await expect(dialog.getByTestId('cn-score-kill-time')).toHaveText(`${timeMs / 1000} 秒`);
    await expect(dialog.getByTestId('cn-score-window-damage')).toHaveText('1');
    const result = await page.evaluate(() => {
      const {fixedBossMetrics, snapshots, appliedTotals} = window.cnScoreReport;
      const kill = fixedBossMetrics.singleBarKill;
      const {snapshotIndex, timeMs} = kill.firstLethal;
      const throughLethal = snapshots.slice(0, snapshotIndex + 1);
      const read = (rows, track, value, sign) => rows.filter(s => s.trackKey === track)
        .reduce((sum, s) => sum + sign * (s.after[value].currentValue - s.before[value].currentValue), 0);
      return {
        kill, lethalSnapshot: snapshots[snapshotIndex], fullToughnessDamage: appliedTotals.enemyToughnessDamage,
        tiesAfterLethal: snapshots.slice(snapshotIndex + 1).filter(s => s.timeMs === timeMs).map(s => s.trackKey),
        observedThroughLethal: {
          enemyHpDamage: read(throughLethal, 'enemyHpDamage', 'enemyHp', -1),
          enemyToughnessDamage: read(throughLethal, 'enemyToughnessDamage', 'enemyToughness', -1),
          selfEnergyChange: read(throughLethal, 'selfEnergyChange', 'selfEnergy', 1),
        },
      };
    });
    expect(result.kill.firstLethal.timeMs).toBe(timeMs);
    expect(result.lethalSnapshot.hitKey).toBe(result.kill.firstLethal.hitKey);
    expect(result.lethalSnapshot.after.enemyHp.currentValue).toBe(0);
    expect(result.kill.appliedTotals).toEqual(result.observedThroughLethal);
    expect(result.tiesAfterLethal).toContain('enemyToughnessDamage');
    expect(result.kill.appliedTotals.enemyToughnessDamage).toBeLessThan(result.fullToughnessDamage);
    await dialog.getByTestId('cn-score-show-lethal').click();
    await expect(dialog.getByTestId('cn-report-event-detail')).toBeFocused();
    await expect(dialog.getByTestId('cn-report-event-detail')).toContainText(`${timeMs / 1000} 秒`);
    await info.attach(label,{body:JSON.stringify(result,null,2),contentType:'application/json'});
    await closeCnScoreReport(dialog);
  }

  await verifyKill(220, 'unshielded-kill');
  await openTarget.click();
  await page.getByTestId('cn-reference-target-shield').fill('300');
  await closeTarget.click();
  await ready(page);
  await verifyKill(580, 'shielded-kill');
  await page.keyboard.press('Control+s');
  await page.reload();
  await ready(page);
  await verifyKill(580, 'shielded-reload');
  expect(errors).toEqual([]);
});

test('@cn-fixed-boss-score excludes a hit exactly at the selected window boundary', async ({page}) => {
  await empty(page);
  test.skip(!await publicBeta(page), '公测固定 Boss 战报');
  await entries(page,10101012).click();
  await ready(page);
  const start = page.getByTestId('cn-planning-start-ms');
  await start.fill('9740');
  await start.press('Tab');
  await ready(page);
  expect(await times(page)).toEqual([9740]);
  const dialog = await openCnScoreReport(page);
  const window = dialog.getByTestId('cn-score-dps-window');
  await window.selectOption('10000');
  await expect(dialog.getByTestId('cn-score-window-damage')).toHaveText('0');
  await window.selectOption('20000');
  await expect(dialog.getByTestId('cn-score-window-damage')).not.toHaveText('0');
  await closeCnScoreReport(dialog);
  await page.getByTestId('cn-timeline-review-toggle').click();
  await expect(page.getByTestId('cn-timeline-review-hit').first()).toHaveAttribute('data-time-ms','10000');
});

test('@cn-fixed-boss-score a hit drains only one bar and the last bar controls the kill', async ({page}, info) => {
  await page.addInitScript(() => {
    const OriginalWorker = window.Worker;
    window.Worker = class extends OriginalWorker {
      constructor(...args) {
        super(...args);
        this.addEventListener('message', ({data}) => {
          if (data.report?.fixedBossMetrics?.hpBars) window.cnMultiBarReport = data.report;
        });
      }
    };
  });
  await empty(page);
  test.skip(!await publicBeta(page), '公测固定 Boss 战报');
  const closeInspector = page.getByTestId('cn-workbench-close-inspector');
  await page.getByTestId('cn-workbench-target').click();
  await page.getByTestId('cn-target-enemy-filter').fill('400069');
  await page.getByTestId('cn-target-enemy').selectOption('400069');
  await page.getByTestId('cn-target-enemy-pack').selectOption('6');
  await page.getByTestId('cn-target-enemy-level').selectOption('80');
  await expect(page.getByTestId('cn-reference-hp')).toHaveValue('413548');
  await closeInspector.click();
  await page.locator('[data-testid="workbench-timeline-lane-label"][data-lane-id="actor-101010"]').getByTestId('cn-lane-build').click();
  await page.getByTestId('cn-reference-attack').fill('10000000');
  await closeInspector.click();
  await entries(page,10101012).click();
  await ready(page);
  const dialog = await openCnScoreReport(page);
  await expect(dialog.getByTestId('cn-score-window-damage')).toHaveText('413,548');
  await expect(dialog.getByTestId('cn-score-kill')).toHaveAttribute('data-status','killed');
  await expect(dialog.getByTestId('cn-score-kill-time')).toHaveText('0.52 秒');
  await expect(dialog.getByTestId('cn-report-hp-bar-change')).toHaveCount(1);
  await expect(dialog.getByTestId('cn-report-hp-bar-change')).toContainText('165,419');
  const evidence = await page.evaluate(() => {
    const { snapshots, fixedBossMetrics } = window.cnMultiBarReport;
    const changes = fixedBossMetrics.hpBars.changes;
    const first = snapshots.find(row => row.trackKey === 'enemyHpDamage' &&
      row.hitKey === changes[0].hitKey && row.timeMs === changes[0].timeMs);
    const kill = fixedBossMetrics.multiBarKill;
    return { first, lethal: snapshots[kill.firstLethal.snapshotIndex], kill, changes };
  });
  expect(evidence.first.after.enemyHpBar).toEqual({index:1,maxHp:248129,remainingHp:248129});
  expect(evidence.first.after.enemyHp.currentValue).toBe(248129);
  expect(evidence.lethal.after.enemyHp.currentValue).toBe(0);
  expect(evidence.kill.appliedTotals.enemyHpDamage).toBe(413548);
  await info.attach('hp-bar-cutoff', {body:JSON.stringify(evidence,null,2),contentType:'application/json'});
  await dialog.getByTestId('cn-score-show-lethal').click();
  await expect(dialog.getByTestId('cn-report-event-detail')).toBeFocused();
  await dialog.getByRole('region', { name: '固定 Boss 战斗统计' }).screenshot({ path: info.outputPath('two-bars.png') });
});

test('@cn-battle-lab recomputes an isolated build on the frozen rotation and keeps the editor draft', async ({page}, info) => {
  const errors = observe(page);
  await empty(page);
  test.skip(!await publicBeta(page), '公测工作台实验室');
  await page.getByTestId('cn-workbench-target').click();
  await page.getByTestId('cn-reference-toughness').fill('1');
  await page.getByTestId('cn-workbench-close-inspector').click();
  await entries(page,10101001).click();
  await ready(page);
  const starts = await times(page);
  await page.getByTestId('workbench-open-battle-lab').click();
  const lab = page.getByTestId('cn-battle-lab');
  await expect(lab.getByTestId('cn-lab-frozen-axis')).toContainText('3217420');
  await lab.getByTestId('cn-lab-attack').fill('2000');
  await lab.getByTestId('cn-lab-run').click();
  const metrics = lab.getByTestId('cn-lab-results');
  const dps = metrics.locator('[data-metric="dps"] td');
  await expect(dps.nth(2)).toHaveText(/^\+/);
  expect(Number((await dps.nth(1).innerText()).replaceAll(',', ''))).toBeGreaterThan(
    Number((await dps.nth(0).innerText()).replaceAll(',', '')));
  await expect(metrics.locator('[data-metric="firstBreakMs"] td').nth(0)).not.toHaveText('—');
  await lab.getByTestId('cn-lab-window').selectOption('10000');
  await expect(metrics.locator('[data-metric="dps"] td').nth(2)).toHaveText(/^\+/);
  await expect(lab.getByTestId('cn-lab-attack')).toHaveValue('2000');
  await lab.screenshot({ path: info.outputPath('loadout-compare.png') });
  await lab.getByTestId('cn-lab-cultivation').check();
  await lab.getByTestId('cn-use-loadout').check();
  await lab.getByTestId('cn-soulessence').selectOption('10122');
  await lab.getByTestId('cn-lab-run').click();
  await expect(dps.nth(1)).toHaveText(/^[\d,.]+$/);
  await lab.getByRole('button', {name:'关闭实验室'}).click();
  await expect(page.getByTestId('workbench-open-battle-lab')).toBeFocused();
  expect(await times(page)).toEqual(starts);
  await page.locator('[data-testid="workbench-timeline-lane-label"][data-lane-id="actor-101010"]').getByTestId('cn-lane-build').click();
  await expect(page.getByTestId('cn-reference-attack')).toHaveValue('1000');
  expect(errors).toEqual([]);
});

test('@cn-battle-lab reads a JSONL fixture locally and keeps an invalid import from replacing it', async ({page}, info) => {
  const errors = observe(page);
  await page.setViewportSize({width:390,height:844});
  await empty(page);
  test.skip(!await publicBeta(page), '公测工作台实验室');
  await page.getByTestId('workbench-open-battle-lab').click();
  const lab = page.getByTestId('cn-battle-lab');
  await lab.getByRole('button', {name:'国服日志'}).click();
  const fixture = [
    {kind:'cn-official-battle-log',schemaVersion:1,source:{region:'cn',channel:'official-server',
      dataBuild:'3371141',encounterId:'contract-fixture'},target:{enemyId:400069,hpBars:[40,60],initialBarIndex:0},observationMs:1000},
    {type:'damage',timeMs:100,sequence:0,hpBefore:40,hpAfter:0,hpDamage:40,barIndex:0},
    {type:'hp-bar',timeMs:100,sequence:1,fromIndex:0,toIndex:1,remainingHp:60},
    {type:'break-state',timeMs:120,sequence:2,state:'breaking'},
    {type:'damage',timeMs:600,sequence:3,hpBefore:60,hpAfter:0,hpDamage:60,barIndex:1},
  ];
  const input = lab.getByTestId('cn-lab-log-file');
  await input.setInputFiles({name:'contract-fixture.jsonl',mimeType:'application/x-ndjson',
    buffer:Buffer.from(fixture.map(row=>JSON.stringify(row)).join('\n'))});
  await expect(lab.getByTestId('cn-lab-log-source')).toContainText('3371141');
  await expect(lab.getByTestId('cn-lab-log-metrics')).toContainText('0.12 秒');
  await expect(lab.getByTestId('cn-lab-log-metrics')).toContainText('0.6 秒');
  await lab.getByTestId('cn-lab-log-filter').selectOption('hp-bar');
  await expect(lab.locator('tbody tr')).toHaveCount(1);
  await expect(lab.locator('tbody tr')).toContainText('1 → 2');
  await input.setInputFiles({name:'other.json',mimeType:'application/json',buffer:Buffer.from('{"kind":"cn-headless-result-report"}')});
  await expect(lab.getByRole('alert')).toContainText('官方服务器来源');
  await expect(lab.getByTestId('cn-lab-log-source')).toContainText('contract-fixture');
  await lab.screenshot({path:info.outputPath('cn-log.png')});
  await lab.getByRole('button',{name:'关闭实验室'}).click();
  await page.getByTestId('workbench-open-battle-lab').click();
  await expect(lab.getByTestId('cn-lab-log-source')).toContainText('contract-fixture');
  expect(errors).toEqual([]);
});

const captureReportPath = process.env.PROMILIA_CAPTURE_REPORT_PATH;
if (captureReportPath) {
  test('@cn-battle-lab reads the original recovered CN capture without uploading it', async ({ page }, info) => {
    const errors = observe(page);
    await empty(page);
    await page.getByTestId('workbench-open-battle-lab').click();
    const lab = page.getByTestId('cn-battle-lab');
    await lab.getByRole('button', { name: '国服日志' }).click();
    const requests = [];
    function observeImportRequest(request) { requests.push(request.method()); }
    page.on('request', observeImportRequest);
    await lab.getByTestId('cn-lab-log-file').setInputFiles(captureReportPath);
    await expect(lab.getByTestId('cn-lab-log-source')).toContainText('丘薮之陲');
    const metrics = lab.getByTestId('cn-lab-log-metrics');
    await expect(metrics.locator('dd')).toHaveText(['12.548 秒', '122,282', '9,745.139', '11 / 11']);
    await expect(lab.getByTestId('cn-lab-capture-counts')).toHaveText(/243 笔服务器伤害回执.*2 笔仅客户端上报.*94 条韧性同步.*0 次观测换条/);
    await expect(lab.getByTestId('cn-lab-capture-damage-check')).toContainText('与敌方逐击实扣一致');
    await expect(lab.getByTestId('cn-lab-log-vs-reference')).toHaveCount(0);
    const target = lab.getByTestId('cn-lab-log-target');
    const filter = lab.getByTestId('cn-lab-log-filter');
    await expect(target.locator('option')).toHaveCount(12);
    await filter.selectOption('unconfirmed-damage');
    await expect(lab.locator('tbody tr')).toHaveCount(2);
    await expect(lab.locator('tbody tr').first()).toContainText('仅客户端上报');
    await target.selectOption({ label: '星鳐 #1 · 23,301 HP' });
    await filter.selectOption('toughness');
    await expect(lab.locator('tbody tr')).toHaveCount(50);
    await expect(lab.locator('tbody tr').first()).toContainText('7,537 / 7,571');
    await expect(metrics.locator('dd')).toHaveText(['23,301', '—', '0 次', '11.75 秒']);
    await lab.screenshot({ path: info.outputPath('cn-capture-toughness.png') });
    await target.selectOption('');
    await filter.selectOption('defeat');
    await expect(lab.locator('tbody tr')).toHaveCount(11);
    await lab.screenshot({ path: info.outputPath('cn-capture-defeats.png') });
    page.off('request', observeImportRequest);
    expect(requests).toEqual([]);
    expect(errors).toEqual([]);
  });

  test('@cn-battle-recovery restores an editable six-lane axis and leaves observed pauses fixed on reload', async ({ page }, info) => {
    const errors = observe(page);
    await empty(page);
    await loadExample(page, 'eq');
    await ready(page);
    const previousStarts = await times(page);
    const tabs = page.getByTestId('workbench-scenario-tab');
    const previousTab = await tabs.count() - 1;
    await page.getByTestId('workbench-import-project-file').setInputFiles(captureReportPath);
    const status = page.getByTestId('cn-captured-axis-status');
    await expect(status).toContainText('12 次可编辑施放 · 3 次切人 · 4 段副本停表');
    const pauses = page.getByTestId('cn-recorded-pause');
    await expect(pauses).toHaveCount(4);
    const ranges = () => pauses.evaluateAll(nodes => nodes.map(node => [+node.dataset.startMs, +node.dataset.endMs]));
    expect(await ranges()).toEqual([[4260, 6189], [9922, 11591], [13012, 13877], [16327, 18550]]);
    await expect(page.locator('[data-lane-kind="actor-kibo"][data-actor-id="actor-199008"]').first()).toBeVisible();
    await pauses.first().click();
    const details = page.getByTestId('cn-capture-event-detail');
    await expect(details).toContainText('SCPausableClockSync');
    await page.getByRole('button', { name: '关闭复盘详情' }).click();

    const cast = page.locator('[data-testid="workbench-timeline-action"][data-skill-id="10101012"]');
    await expect(cast).toHaveAttribute('data-start-ms', '1141');
    await expect(cast).toHaveAttribute('data-display-duration-ms', '1799');
    await cast.click();
    await page.getByTestId('cn-captured-action-details').click();
    await expect(details).toContainText('技能协议时刻');
    await page.getByRole('button', { name: '关闭复盘详情' }).click();
    const drag = await grab(page, cast);
    await drag.move(360);
    await page.mouse.up();
    const moved = Number(await cast.getAttribute('data-start-ms'));
    expect(moved).toBeGreaterThan(1300);
    await expect(cast).toHaveAttribute('data-display-duration-ms', '1799');
    expect(await ranges()).toEqual([[4260, 6189], [9922, 11591], [13012, 13877], [16327, 18550]]);
    await page.keyboard.press('Control+s');
    await page.reload();
    await expect(cast).toHaveAttribute('data-start-ms', String(moved));
    await expect(status).not.toContainText('原始事件尚未载入');
    await expect(pauses).toHaveCount(4);
    await page.screenshot({ path: info.outputPath('cn-recovered-battle-axis.png') });

    await page.getByTestId('workbench-open-runtime').click();
    const lab = page.getByTestId('cn-battle-lab');
    const filter = lab.getByTestId('cn-lab-log-filter');
    await expect(lab.getByTestId('cn-lab-log-source')).toContainText('丘薮之陲');
    await filter.selectOption('damage');
    await lab.locator('tbody tr').first().getByRole('button', { name: '查看' }).click();
    await expect(details).toContainText('双向匹配');
    await expect(details).toContainText('real_damage');
    await expect(details).toContainText('攻击者能量原值');
    await expect(details).toContainText('伤害元素配置');
    await expect(details).toContainText('暴击随机原值');
    await filter.selectOption('buff');
    await lab.locator('tbody tr[data-event-type="buff"]').filter({ hasText: '添加' }).first().getByRole('button', { name: '查看' }).click();
    await expect(details).toContainText('层数');
    await expect(details).toContainText('压缩字段');
    await filter.selectOption('bullet-create');
    await expect(lab.locator('tbody tr')).toHaveCount(41);
    await lab.getByRole('button', { name: '关闭实验室' }).click();
    await tabs.nth(previousTab).click();
    expect(await times(page)).toEqual(previousStarts);
    await expect(pauses).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('@cn-battle-recovery creates an axis from the lab on a narrow screen', async ({ page }) => {
    test.setTimeout(30_000);
    const errors = observe(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await empty(page);
    await page.getByTestId('workbench-open-battle-lab').click();
    const lab = page.getByTestId('cn-battle-lab');
    await lab.getByRole('button', { name: '国服日志' }).click();
    await lab.getByTestId('cn-lab-log-file').setInputFiles(captureReportPath);
    await lab.getByTestId('cn-lab-create-axis').click();
    await expect(lab).toHaveCount(0);
    await expect(page.getByTestId('cn-captured-axis-status')).toContainText('4 段副本停表');
    await expect(page.getByTestId('cn-recorded-pause')).toHaveCount(4);
    await page.getByTestId('cn-review-layers-toggle').click();
    await page.getByTestId('cn-review-layer-hit').uncheck();
    await page.getByTestId('cn-review-layer-buff').check();
    await page.getByTestId('cn-review-layers-toggle').click();
    await page.locator('.cn-review-recorded-event').filter({ visible: true }).first().click();
    await expect(page.getByTestId('cn-capture-event-detail')).toContainText('element_info');
    await expect(page.getByTestId('cn-timeline-review-event')).toHaveAccessibleName('附近回执');
    expect(errors).toEqual([]);
  });
}
