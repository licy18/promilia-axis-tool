import {it,expect} from 'vitest';
import current from '../../../fixtures/client-intake/cn-xiaoyu-current-source-2243147.json';
import {resolveCnSourceSnapshot} from '../../simulation/compiler/cnSourceSnapshot';
import {createCanonicalHeadlessCombatCore} from '../../simulation/headless/canonicalHeadlessCombatCore';

it('preserves independent current package versions and prevents dropping declared provenance',()=>{
  const data={kind:'cn-headless-source',rulesetId:'cn-pc-0.3.0.6',build:'2160028',heroBundles:[current.heroBundle],sourceSnapshot:current.sourceSnapshot};
  const result=resolveCnSourceSnapshot(data);
  expect(result.dataBuild).toBe('2243147');expect(result.packageBuilds.default_package).toBe('2230156');
  result.packageBuilds.default_package='modified';
  expect(data.sourceSnapshot.packageBuilds.default_package).toBe('2230156');
  const omitted={...data,sourceSnapshot:undefined};
  expect(()=>createCanonicalHeadlessCombatCore({gameData:omitted}).catalog()).toThrow('requires its source snapshot');
  for(const alter of [s=>{s.packageBuilds.raw_streaming_package='other';},s=>{s.mechanicsBuild='other';},
    s=>{s.characterIds=[];},s=>{s.characterIds.push(101010);},s=>{s.evidence=[null];}]) {
    const copy=structuredClone(data);alter(copy.sourceSnapshot);
    expect(()=>resolveCnSourceSnapshot(copy)).toThrow('consistent');
  }
  expect(resolveCnSourceSnapshot({heroBundles:[{hero:{id:101010}}]})).toBeNull();
});
