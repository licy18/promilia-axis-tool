// A transient editing transaction. Keep publishing completed core snapshots
// during continuous pointer movement; replacing every in-flight promise would
// starve the preview until the pointer stopped. Never mutate a saved draft.
export function createCnTimelineGesturePreview({getWorker,onChange}) {
  let epoch=0,latest=null,active=null,report=null,reportKey='',diagnostic=null,disposed=false;
  function publish(status,error='') {
    if(!latest||disposed)return;
    onChange({...latest,active:true,status,error,report,reportKey,
      pendingError:status==='running'&&diagnostic?.status==='blocked'?diagnostic.error:''});
  }
  async function pump() {
    if(active||!latest||disposed||latest.issues?.length)return;
    const request=latest,token={epoch,job:null};active=token;
    try {
      const worker=await getWorker();
      if(token.epoch!==epoch||disposed)return;
      token.job=worker.start(request.options,'拖动中占轴预览',{bossScope:request.bossScope,resultMode:request.resultMode??'timeline'});
      const result=await token.job.promise;
      if(token.epoch!==epoch||disposed)return;
      if(latest.key===reportKey&&request.key!==latest.key)return;
      diagnostic={key:request.key,status:'ready',error:''};
      report=result;reportKey=request.key;
      publish(latest.key===request.key?'ready':latest.issues?.length?'blocked':'running',latest.issues?.join('；')??'');
    } catch(error) {
      if(token.epoch===epoch&&!disposed&&latest.key!==reportKey){
        diagnostic={key:request.key,status:'blocked',error:error.message};
        publish(latest.issues?.length?'blocked':latest.key===request.key?'blocked':'running',
          latest.issues?.length?latest.issues.join('；'):latest.key===request.key?error.message:'');
      }
    } finally {
      if(active===token)active=null;
      if(token.epoch===epoch&&!disposed&&latest?.key!==request.key&&latest?.key!==reportKey)void pump();
    }
  }
  return {
    update(request) {
      if(disposed||latest?.key===request.key)return;
      latest=request;
      publish(request.issues?.length?'blocked':reportKey===request.key?'ready':'running',request.issues?.join('；')??'');
      if(reportKey!==request.key)void pump();
    },
    clear() {
      epoch++;latest=null;report=null;reportKey='';diagnostic=null;
      active?.job?.cancel({terminateActive:true});active=null;onChange(null);
    },
    dispose() {this.clear();disposed=true;},
  };
}
