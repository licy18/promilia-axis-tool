// Register before loading modules that fetch JSON with top-level await. A
// message arriving during that fetch must wait here, rather than be lost
// before the listener exists.
let runtimePromise=null;
self.onmessage=async({data})=>{
  try {
    runtimePromise??=import('./cnPlanningWorkerRuntime').then(module=>module.createCnPlanningWorkerRuntime());
    const processRequest=await runtimePromise;
    const response=await processRequest(data);
    if(data.resultMode==='edit-fast'){
      const {packCnEditFastResponse}=await import('../../simulation/projection/cnEditOverlayProjection');
      self.postMessage(packCnEditFastResponse(response));
    }else self.postMessage(response);
  }
  catch(error){self.postMessage({id:data.id,ok:false,error:error.message??String(error)});}
};
