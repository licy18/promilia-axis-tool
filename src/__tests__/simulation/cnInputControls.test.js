import {it,expect} from 'vitest';
import raw from '../../../fixtures/client-intake/cn-input-ignore-routing-2302423.json';
import source from '../../data/cnInputControlSource.json';
import {assertCnSourceInputAllowed} from '../../simulation/mechanics/cnInputControls';

it('matches the source jump-table bytes and tests heavy and E against skill ignore rather than attack ignore',()=>{
  const bytes=Buffer.from(raw.tableHex,'hex');
  for(const event of [1,2,3,4,7,10]) {
    const target=bytes.readUInt32LE((event-1)*4),branch=raw.branches.find(b=>b.targetRva===target);
    const code=Buffer.from(branch.firstFiveHex,'hex');expect(code[0]).toBe(0xbb);
    expect(source.inputEventToPlayerInputType[event]).toBe(code.readUInt32LE(1));
  }
  const controls={ignoreWindows:[{actorId:'a',playerInputTypes:[3],endMs:200,blockedUpdateTimes:[100]}]};
  const input={controls,actorId:'a',timeMs:100};
  expect(()=>assertCnSourceInputAllowed({...input,inputType:1})).toThrow('来源输入屏蔽');
  expect(()=>assertCnSourceInputAllowed({...input,inputType:2})).not.toThrow();
  controls.ignoreWindows[0].playerInputTypes=[5];
  expect(()=>assertCnSourceInputAllowed({...input,inputType:1})).not.toThrow();
  expect(()=>assertCnSourceInputAllowed({...input,inputType:2})).toThrow('来源输入屏蔽');
  expect(()=>assertCnSourceInputAllowed({...input,inputType:3})).toThrow('来源输入屏蔽');
  expect(()=>assertCnSourceInputAllowed({...input,inputType:4})).not.toThrow();
});
