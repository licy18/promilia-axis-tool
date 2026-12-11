import {it,expect,vi,afterEach} from 'vitest';
import {startCnHeadlessWorker} from '../../features/workbench/cnHeadlessWorkerClient';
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
