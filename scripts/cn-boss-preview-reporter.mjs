import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

export const CN_BOSS_ACCEPTANCE_CASES=['boss-start','boss-mixed','boss-reentry','boss-loadout','boss-guard','boss-display','boss-drag','boss-library-drag','boss-context','boss-grid','boss-append',
  'boss-burst','boss-scroll','boss-sequence','boss-clipboard','boss-workspace','boss-shortcuts','boss-queue-cancel','boss-extent'];
export default class CnBossPreviewReporter {
  constructor(options={}){this.tests=[];this.startedAt=new Date().toISOString();this.outputFile=options.outputFile??'work/cn-boss-release/single-lane/browser-original.json';}
  onTestEnd(test,result){this.tests.push({title:test.title,status:result.status,durationMs:result.duration,errors:result.errors.map(e=>e.message??String(e))});}
  async onEnd(result){
    const checks=CN_BOSS_ACCEPTANCE_CASES.flatMap(id=>[1440,390].map(width=>({id,width,passed:this.tests.some(t=>t.title.includes(`[${id}]`)&&t.title.includes(`${width}`)&&t.status==='passed')})));
    const ready=result.status==='passed'&&checks.every(c=>c.passed)&&this.tests.every(t=>t.status==='passed');
    const report={schemaVersion:1,kind:'cn-boss-preview-acceptance',scopeId:'cn-xiaoyu-fixed-boss-v1',
      startedAt:this.startedAt,finishedAt:new Date().toISOString(),
      environment:{server:'vite-preview',source:process.env.PROMILIA_BOSS_DIST_DIR??'dist-cn-boss-rc8-final',platform:process.platform,node:process.version},
      assumptions:{enemyMoves:false,enemyAttacks:false,defaultHit:true},
      decision:{status:ready?'ready-for-user-review':'blocked',readyForUserReview:ready,wholeCharacterAccepted:false,liveClientParity:'not-accepted'},
      checks,tests:this.tests};
    const output=path.resolve(this.outputFile);
    await mkdir(path.dirname(output),{recursive:true});await writeFile(output,JSON.stringify(report,null,2)+'\n','utf8');
  }
}
