import {it,expect,vi,afterEach} from 'vitest';
import {startCnHeadlessWorker} from '../../features/workbench/cnHeadlessWorkerClient';
import {processWorkbenchProjectFile} from '../../domain/workbenchProjectFileReceiver';
afterEach(()=>vi.unstubAllGlobals());
it('terminates worker after success and cancellation',async()=>{
  const workers=[];
  vi.stubGlobal('Worker',class {constructor(){this.terminate=vi.fn();this.postMessage=vi.fn();workers.push(this);}});
  const first=startCnHeadlessWorker({project:{}},'source.json');
  workers[0].onmessage({data:{ok:true,report:{kind:'test-report'}}});
  await expect(first.promise).resolves.toEqual({kind:'test-report'});
  expect(workers[0].terminate).toHaveBeenCalledOnce();
  const second=startCnHeadlessWorker({},'cancel.json');second.cancel();second.cancel();
  await expect(second.promise).rejects.toThrow('已取消');expect(workers[1].terminate).toHaveBeenCalledOnce();
  workers[1].onmessage({data:{ok:true,report:{stale:true}}});workers[1].onerror({message:'late'});
  expect(workers[1].terminate).toHaveBeenCalledOnce();
});
it('does not dispatch a slow file after a newer import supersedes it',async()=>{
  const input={gameData:{kind:'cn-headless-source',rulesetId:'cn-pc-0.3.0.6'},cnCombatContract:{rulesetId:'cn-pc-0.3.0.6'},project:{actors:[{id:'a'}],actions:[]}};
  let release,current=true;const onCnInput=vi.fn(),onStatus=vi.fn();
  const pending=processWorkbenchProjectFile({name:'old.json',text:()=>new Promise(resolve=>{release=resolve;})},{isCurrent:()=>current,onCnInput,onStatus});
  await vi.waitFor(()=>expect(release).toBeTypeOf('function'));
  current=false;
  await processWorkbenchProjectFile({name:'new.json',text:async()=>JSON.stringify(input)},{onCnInput,onStatus});
  release(JSON.stringify(input));expect(await pending).toBe(false);
  expect(onCnInput).toHaveBeenCalledTimes(1);expect(onCnInput.mock.calls[0][1]).toBe('new.json');
});
it('dispatches a single-actor CN envelope without replacing the project',async()=>{
  const input={gameData:{kind:'cn-headless-source',rulesetId:'cn-pc-0.3.0.6'},cnCombatContract:{rulesetId:'cn-pc-0.3.0.6'},project:{actors:[{id:'a'}],actions:[]}};
  const onProject=vi.fn(),onCnInput=vi.fn();
  expect(await processWorkbenchProjectFile({name:'input.json',text:async()=>JSON.stringify(input)},{onProject,onCnInput})).toBe(true);
  expect(onProject).not.toHaveBeenCalled();expect(onCnInput).toHaveBeenCalledWith(input,'input.json');
});
