import {test,expect} from '@playwright/test';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {readFile} from 'node:fs/promises';
test('bounds real warm occupancy latency and keeps the UI worker persistent',async({baseURL})=>{
  const label=process.env.PROMILIA_PERF_LABEL??'after';
  const {stdout}=await promisify(execFile)(process.execPath,['work/cn-boss-release/benchmark-ui-performance.mjs'],{
    env:{...process.env,PROMILIA_PERF_LABEL:label,PROMILIA_PERF_URL:baseURL},encoding:'utf8',timeout:85000,maxBuffer:2*1024*1024,
  });
  console.log(stdout.trim());
  const report=JSON.parse(await readFile('work/cn-boss-release/performance-'+label+'.json','utf8'));
  expect(report.errors).toEqual([]);
  for(const session of report.sessions)expect(session.workers.length).toBeLessThanOrEqual(1);
  for(const check of report.checks.filter(row=>row.name.startsWith('warm-move')))expect(check.ms).toBeLessThan(1000);
  expect(report.checks.find(row=>row.name==='burst-five-normals').ms).toBeLessThan(5000);
  const session=report.sessions[0];
  for(const phase of ['warm-move-200','warm-move-400','warm-move-600']){
    const span=session.timelineSpans.find(row=>row.phase===phase);expect(span).toBeDefined();expect(span.ms).toBeLessThan(500);
  }
  const frames=session.dragFrames.filter(ms=>ms>0).sort((a,b)=>a-b);expect(frames.length).toBeGreaterThan(15);
  expect(frames[Math.floor(frames.length*.95)]).toBeLessThan(40);
  expect(Math.max(...frames)).toBeLessThan(150);
});
