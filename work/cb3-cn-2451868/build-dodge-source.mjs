import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const repo=resolve(fileURLToPath(new URL('../..',import.meta.url)));
const read=async p=>JSON.parse(await readFile(resolve(repo,p),'utf8'));
const [programs,logic]=await Promise.all([read('work/visual-continuation/xiaoyu-track-groups-20261016/action-programs.json'),
  read('work/cb3-cn-2302423/tables/Assets/ResourcesAssets/Config/NewTable/skillsub_logic.json')]);
const ids=[10101014,10101024,10101015];
const source={id:'cn-ground-tap-dodge-v1',mechanicsBuild:'2160028',cachedDataBuild:'2302423',
  programs:ids.map(id=>{const rows=programs.programs.filter(p=>p.controlId===id&&p.formIndex===0);
    if(rows.length!==1)throw new Error('Dodge program missing');return rows[0];}),
  logicRows:ids.map(id=>{const rows=logic.rows.filter(r=>r.skillId===id);if(rows.length!==1)throw new Error('Dodge logic missing');return rows[0];}),
  nativeMethods:{input:'0x1844f90',normalSlot:'0x18421b0',startSkill:'0x1687000',ready:'0x5990cf0',cooldownCast:'0x5973c70',
    cooldownRefresh:'0x59742f0',skillUpdate:'0x5991310',refreshSkillCooldown:'0x1ca7390',dodgeStart:'0x16a4410',
    continuousBridgeEvent:'0x16ae9e0',continuousBridgeUpdate:'0x16b0690'},
  evidence:['work/visual-continuation/dodge-cast-probes-20261017.log','work/visual-continuation/dodge-cooldown-probes-20261017.log',
    'work/visual-continuation/dodge-runtime-probes-20261017.log','work/visual-continuation/dodge-normal-bridge-probes-20261017.log'],
  scope:'ground tap input and idle cooldown reference; no incoming attacks, witch time, aerial marker, held sprint or geometry'};
await writeFile(resolve(repo,'src/data/cnPlanningDodgeSource.json'),JSON.stringify(source)+'\n','utf8');
console.log(JSON.stringify({programs:source.programs.length,logicRows:source.logicRows.length}));
