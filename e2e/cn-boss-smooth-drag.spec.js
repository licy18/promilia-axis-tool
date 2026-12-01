import {test,expect} from '@playwright/test';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
test('keeps the adjacent edge and grabbed row aligned throughout continuous motion',async({baseURL})=>{
  const {stdout}=await promisify(execFile)(process.execPath,['work/cn-boss-release/smooth-drag/benchmark-grab-motion.mjs','--assert-smooth'],{
    env:{...process.env,PROMILIA_SMOOTH_URL:baseURL},encoding:'utf8',timeout:85000,maxBuffer:1024*1024,
  });
  console.log(stdout.trim());
});

test('keeps typed start time when a pending worker reply re-renders the editor before blur',async({page})=>{
  await page.addInitScript(()=>{
    window.__holdTimelineReplies=false;window.__timelineReplies=[];
    const Native=window.Worker;
    window.Worker=class extends Native{constructor(...args){super(...args);this.addEventListener('message',event=>{
      if(window.__holdTimelineReplies&&event.isTrusted){event.stopImmediatePropagation();
        window.__timelineReplies.push(()=>this.dispatchEvent(new MessageEvent('message',{data:event.data})));}
    });}};
  });
  await page.goto('/#/workbench');
  const ready=()=>expect(page.getByTestId('cn-timeline-status')).toHaveAttribute('data-status','ready',{timeout:30000});await ready();
  const panel=page.getByTestId('cn-boss-release');await panel.locator('summary').click();await page.getByTestId('cn-boss-example-empty').click();await panel.locator('summary').click();
  const entry=page.locator('[data-testid="workbench-skill-entry"][data-skill-id="10101012"]');await entry.click();await ready();
  await page.evaluate(()=>{window.__holdTimelineReplies=true;});await entry.click();
  const field=page.getByTestId('cn-planning-start-ms');await field.fill('17000');
  await expect.poll(()=>page.evaluate(()=>window.__timelineReplies.length)).toBeGreaterThan(0);
  await page.evaluate(()=>{window.__holdTimelineReplies=false;window.__timelineReplies.splice(0).forEach(release=>release());});await ready();
  await expect(field).toHaveValue('17000');
  await expect(page.getByTestId('workbench-timeline-action').nth(1)).toHaveAttribute('data-start-ms','16000');
  await field.press('Tab');await ready();
  await expect(page.getByTestId('workbench-timeline-action').nth(1)).toHaveAttribute('data-start-ms','17000');
});
