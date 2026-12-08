import {describe,it,expect} from 'vitest';
import source from '../../../fixtures/client-intake/cn-xiaoyu-first-freeze-2160028.json';
import {createCnFreezeClock} from '../../simulation/mechanics/cnFreezeClock';
const curve=source.object.data.fields.timeScaleCurve.fields;
describe('CN isolated hit freeze state',()=>{
  it('rejects shorter restart, accepts equal restart and decrements before curve sampling',()=>{
    const clock=createCnFreezeClock(),start={kind:'actor',id:'a',frameCount:2,curve,ignoreGlobalScale:true};
    expect(clock.start(start).scale).toBe(6553/65536);
    expect(clock.start({...start,frameCount:1}).accepted).toBe(false);
    expect(clock.start(start).accepted).toBe(true);
    const tick={kind:'actor',id:'a',globalDeltaSeconds:.25,localDeltaSeconds:0,ignoreEntityGlobalScale:false,fixedDeltaSeconds:.25,maxFixedUpdateFrame:1};
    expect(clock.tick(tick).scale).toBe(12995/65536);
    expect(clock.tick(tick)).toMatchObject({remaining:0,scale:1,complete:false});
    expect(clock.tick(tick).complete).toBe(true);
    expect(()=>clock.start(start)).toThrow('release');
    clock.release(start);expect(clock.start(start).accepted).toBe(true);
  });
  it('uses local delta for the target and honors entity ignore-self/global scale flags',()=>{
    const clock=createCnFreezeClock();clock.start({kind:'enemy',id:'e',frameCount:2,curve,ignoreGlobalScale:false});
    expect(clock.tick({kind:'enemy',id:'e',globalDeltaSeconds:.25,localDeltaSeconds:0,ignoreEntityGlobalScale:false,
      fixedDeltaSeconds:.25,maxFixedUpdateFrame:1}).remaining).toBe(2);
    const args={kind:'enemy',id:'e',globalScale:.5,ignoreEntityGlobalScale:false,ignoreSelfTimeScale:false};
    expect(clock.entityScale(args)).toBe(Math.fround((6553/65536)*.5));
    expect(clock.entityScale({...args,ignoreSelfTimeScale:true})).toBe(.5);
    expect(clock.entityScale({...args,ignoreEntityGlobalScale:true})).toBe(6553/65536);
  });
});
