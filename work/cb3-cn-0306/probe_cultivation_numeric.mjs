import fs from 'node:fs';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';
const root = new URL('./',import.meta.url);
const catalog=JSON.parse(fs.readFileSync(new URL('native-cultivation.json',root),'utf8'));
const bundle=new URL('cultivation-static.bundle.js',root);
await build({entryPoints:['src/simulation/mechanics/verifiedCombatStaticProperties.js'],bundle:true,
  platform:'node',format:'esm',outfile:fileURLToPath(bundle)});
{
  const {compileVerifiedStaticActorProperties:compile}=await import(bundle.href);
  const mechanicsPackage={rulesetId:catalog.rulesetId,nativeCultivationCatalog:catalog};
  const results=[];
  function run(actor,kind) {
    const r=compile({actor,mechanicsPackage});
    const component=r.staticComponents.find(c=>c.kind===kind);
    results.push({characterId:actor.characterId,level:actor.level,soulId:actor.loadout.soulessenceId,
      kind,component,panel:r.knownSourcePanel,errors:r.unresolved.filter(i=>i.code==='native-static-component-unresolved')});
    if (!component || !r.knownSourcePanel || r.ready || r.applied) throw new Error(JSON.stringify(results.at(-1)));
  }
  for (const h of catalog.tables.hero.filter(h=>h.isUsable)) {
    const ranks=catalog.tables.hero_rank.filter(r=>r.heroId===h.id).sort((a,b)=>a.rank-b.rank);
    for (const [level,rank] of [[1,ranks[0].rank],[ranks.at(-1).rankLevelLimit,ranks.at(-1).rank]])
      run({characterId:h.id,level,cultivation:{rank,grade:0,breakLevel:0},loadout:{equipment:[]}},'native-actor-base');
  }
  for (const soul of catalog.tables.soulessence) {
    const rank=catalog.tables.soulessence_rank.filter(r=>r.relatedId===soul.id).sort((a,b)=>b.rank-a.rank)[0];
    run({characterId:101003,level:100,cultivation:{rank:5,grade:0,breakLevel:0},loadout:{equipment:[],
      soulessenceId:soul.id,soulessenceRank:rank.rank,soulessenceLevel:rank.rankLevelLimit,soulessenceGrade:0}},'native-soulessence-base');
  }
  fs.writeFileSync(new URL('cultivation-numeric-source-results.json',root),JSON.stringify({results,combatRuntimeReady:false},null,2));
  const equipmentResults=[];
  for (const item of catalog.tables.accessory) {
    const levels=catalog.tables.accessory_level.filter(r=>r.accessoryId===item.id).sort((a,b)=>a.level-b.level);
    if (!levels.length) {equipmentResults.push({id:item.id,status:'missing-level-source'});continue;}
    for (const level of new Set([levels[0].level,levels.at(-1).level])) {
      const actor={characterId:101003,level:100,cultivation:{rank:5,grade:0,breakLevel:0},
        loadout:{equipment:[{id:item.id,level}]}};
      const r=compile({actor,mechanicsPackage});
      equipmentResults.push({id:item.id,level,panel:r.knownSourcePanel,components:r.staticComponents,
        issues:r.unresolved,status:r.knownSourcePanel?'panel-produced':'unresolved'});
    }
  }
  fs.writeFileSync(new URL('cultivation-equipment-panel-results.json',root),JSON.stringify({results:equipmentResults,combatRuntimeReady:false},null,2));
  console.log({equipmentCases:equipmentResults.length,panels:equipmentResults.filter(r=>r.panel).length});
  console.log({actorCases:results.filter(r=>r.kind==='native-actor-base').length,soulCases:results.filter(r=>r.kind==='native-soulessence-base').length});
}
