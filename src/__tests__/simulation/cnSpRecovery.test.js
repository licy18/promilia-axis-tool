import {describe,it,expect} from 'vitest';
import {createCnSpRecoveryAdmission} from '../../simulation/mechanics/cnSpRecovery';

describe('current CN native hit SP receiver admission',()=>{
  const record=(id,time,intervalMs=1000,lockGetTimerSeconds=0)=>({id,battleTimeSeconds:time,intervalMs,lockGetTimerSeconds});
  it('uses inclusive float-clock intervals per receiver and recovery instance',()=>{
    const admit=createCnSpRecoveryAdmission();
    const run=(actorId,id,time)=>admit({actorId,recovery:record(id,time)});
    expect(run('a','1',10).allowed).toBe(true);
    expect(run('a','1',10.5).allowed).toBe(false);
    expect(run('a','2',10.5).allowed).toBe(true);
    expect(run('b','1',10.5).allowed).toBe(true);
    expect(run('a','1',11).allowed).toBe(true);
    expect(run('a','1',11).allowed).toBe(false);
  });
  it('consumes the interval before the receiver lock check',()=>{
    const admit=createCnSpRecoveryAdmission();
    expect(admit({actorId:'a',recovery:record('1',0,1000,1)}).reason).toBe('native-sp-locked');
    expect(admit({actorId:'a',recovery:record('1',0.5)}).reason).toBe('native-sp-interval');
    expect(admit({actorId:'a',recovery:record('1',1)}).allowed).toBe(true);
  });
  it('promotes the float clock to double before subtracting',()=>{
    const admit=createCnSpRecoveryAdmission();
    admit({actorId:'a',recovery:record('1',0.3)});
    // 1.2999999523162842 - .30000001192092896 < 1.
    expect(admit({actorId:'a',recovery:record('1',1.3)}).allowed).toBe(false);
    expect(admit({actorId:'a',recovery:record('1',1.300001)}).allowed).toBe(true);
  });
  it('rejects missing native context, clock rollback and invalid instance IDs',()=>{
    const admit=createCnSpRecoveryAdmission();
    expect(()=>admit({actorId:'a',recovery:{id:'1'}})).toThrow('requires native');
    expect(()=>admit({actorId:'a',recovery:record('18446744073709551616',0)})).toThrow();
    admit({actorId:'a',recovery:record('1',2)});
    expect(()=>admit({actorId:'a',recovery:record('2',1)})).toThrow('regressed');
  });
});
