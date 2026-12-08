// Register before loading modules that fetch JSON with top-level await. A
// message arriving during that fetch must wait here, rather than be lost
// before the listener exists.
let runtimePromise=null;
self.onmessage=async({data})=>{
  try {
    runtimePromise??=import('./cnPlanningWorkerRuntime').then(module=>module.createCnPlanningWorkerRuntime());
    const processRequest=await runtimePromise;
    self.postMessage(await processRequest(data));
  }
  catch(error){self.postMessage({id:data.id,ok:false,error:error.message??String(error)});}
};
