import {resolveEntityWrap} from './entity-task-handlers.js';
import {compareNativeFloat} from './blackboard-task-handlers.js';
const f=Math.fround;

// Geometry queries remain with the declared shared world (actual point or
// collider reference). Default hit alone does not answer these AI conditions.
export function createSpatialTaskHandlers({world}){
  const resolve=(p,bindings,context)=>resolveEntityWrap(bindings.read(p,null),world,context);
  return (source,bindings)=>{
    const type=source.$type?.split('.').at(-1);
    if(type==='CheckDistanceToEntity'){
      let lastFrame=-1,lastResult=false;
      return {onCheck(context){
        const other=resolve(source.checkTarget,bindings,context);if(!other)return false;
        if(!Number.isSafeInteger(context.hostFrame))throw new Error('距离条件需要实际宿主帧号');
        // Preserve the current client's unusual next-frame reuse exactly.
        if(context.hostFrame===lastFrame+1)return lastResult;
        const self=world.getEntity(world.selfId,context),distance=world.queryEntityDistanceSquared({self,target:other,
          kind:source.distanceType??0,context});
        if(!Number.isFinite(distance))throw new Error('距离查询未绑定，不以默认命中替代');
        const threshold=f(f(bindings.read(source.distance,10))+f(source.extraDistance??0));
        lastResult=compareNativeFloat(distance,f(threshold*threshold),source.checkType??2,source.floatingPoint??.05);
        lastFrame=context.hostFrame;return lastResult;
      }};
    }
    if(type==='CheckTwoVectorAngle')return {onCheck(context){
      const start1=resolve(source.vector1StartEntity,bindings,context),end1=resolve(source.vector1EndEntity,bindings,context);
      if(!start1||!end1)return false;
      const start2=resolve(source.vector2StartEntity,bindings,context),end2=resolve(source.vector2EndEntity,bindings,context);
      if(!start2||!end2)throw new Error('原生夹角检查第二向量实体缺失');
      const angle=world.queryEntityVectorAngle({start1,end1,start2,end2,axis:{x:0,y:1,z:0},context});
      if(!Number.isFinite(angle))throw new Error('夹角查询未绑定');
      const clockwise=bindings.read(source.isClockwise,false),limit=source.angle==null?10:bindings.read(source.angle,0);
      return (clockwise&&angle>=0||!clockwise&&angle<0)&&Math.abs(angle)>limit&&Math.abs(angle)<180;
    }};
    if(type==='CheckDistanceToLayer'){
      let lastFrame=-1,lastResult=false;
      return {onCheck(context){
        const entity=resolve(source.checkTarget,bindings,context);if(!entity)return false;
        if(!Number.isSafeInteger(context.hostFrame))throw new Error('层距离条件需要实际宿主帧号');
        if(context.hostFrame===lastFrame+1)return lastResult;
        const query=world.queryEightDirectionLayer({entity,layer:source.checkTargetLayer?.value,
          distance:source.distance==null?3:bindings.read(source.distance),angles:[0,90,180,-90,45,-45,135,-135],context});
        if(!query||typeof query.hit!=='boolean')throw new Error('八方向查询未绑定，不默认认为无障碍');
        if(query.hit&&query.offsetSquared>.001){
          if(!Number.isFinite(query.signedAngle))throw new Error('障碍命中缺少实际角度');
          bindings.write(source.angle,f(query.signedAngle));
        }
        lastResult=query.hit;lastFrame=context.hostFrame;return lastResult;
      }};
    }
    return null;
  };
}
