import {it,expect} from 'vitest';
import {execFileSync} from 'node:child_process';

it('includes the actual initial Enemy area UID child and terminates a back-reference without changing input objects',()=>{
  const result=execFileSync('python',['-X','utf8','-c',`
import copy,json,sys
from pathlib import Path
sys.path.insert(0,str(Path('scripts').resolve()))
from client.native_layer_dependencies import collect_layer_dependency_closure
source=json.loads(Path('src/data/generated/cn-character-sources/cnCharacterSource_108002.json').read_text())['summonSource']['enemySources']['310283']
area=next(o for o in source['objects'] if o['key'].endswith('ast_310283066.asset|0'))
child=next(o for o in source['objects'] if o['key'].endswith('ast_108002103.asset|0'))
before=copy.deepcopy([area,child]);formulas=[{'id':1,'formula':[]},{'id':5,'formula':[]}]
result=collect_layer_dependency_closure([], [area], formulas, {}, {child['key']:child})
assert result['addedKeys']==[child['key']] and len(result['objects'])==2 and not result['issues']
loop=copy.deepcopy(child);loop['data']['fields']['testBackReference']={'assetPath':area['source']['assetPath'],'localId':area['source']['localId']}
cyclic=collect_layer_dependency_closure([], [area], formulas, {}, {area['key']:area,loop['key']:loop})
assert len(cyclic['objects'])==2 and cyclic['addedKeys']==[child['key']]
assert [area,child]==before
print(json.dumps({'included':child['data']['fields']['elementConfigId'],'type':child['source']['type'],'cycleTerminated':True,'originalInputsPreserved':True}))
`],{cwd:process.cwd(),encoding:'utf8'});
  expect(JSON.parse(result)).toEqual({included:108002103,type:'ConfigTControlElementParams',cycleTerminated:true,originalInputsPreserved:true});
});
