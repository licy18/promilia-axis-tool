import {it,expect} from 'vitest';
import {stepCnPlayerSkillInput} from '../../domain/actionInputSemantics';

const initial=()=>({keyState:'none',pressedTimeSeconds:0});
const down=state=>stepCnPlayerSkillInput(state,{kind:'key',isPress:true});
const up=state=>stepCnPlayerSkillInput(state,{kind:'key',isPress:false});
const update=(state,pressAccepted,deltaSeconds=0.02)=>stepCnPlayerSkillInput(state,{kind:'update',pressAccepted,deltaSeconds});

it('keeps a Down/Up batch before Update distinct from a successful Press',()=>{
  const pressed=down(initial());
  expect(pressed.callbackState.keyState).toBe('none');
  const released=up(pressed.state);
  expect(released.callback).toBe('key-up');
  expect(released.callbackState.keyState).toBe('none');
  expect(update(released.state,true).callback).toBeNull();
  const accepted=update(down(initial()).state,true);
  expect(accepted.callbackState.keyState).toBe('pressed');
  expect(accepted.state.keyState).toBe('none');
  expect(up(accepted.state).callback).toBe('trigger-charge');
});

it('retains failed Press state until Up and does not reset time on duplicate Down',()=>{
  const pending=update(down(initial()).state,false);
  const repeated=down(pending.state);
  expect(repeated.callback).toBeNull();
  expect(repeated.state).toEqual(pending.state);
  expect(up(repeated.state).callback).toBe('key-up');
});

it('uses native float accumulation and applies the forbidden gate only to Down',()=>{
  let state=down(initial()).state,expected=0;
  for(let i=0;i<13;i++){
    expected=Math.fround(expected+Math.fround(0.02));
    state=update(state,false).state;
  }
  expect(state.pressedTimeSeconds).toBe(expected);
  expect(stepCnPlayerSkillInput(initial(),{kind:'key',isPress:true,forbidden:true}).callback).toBeNull();
  expect(stepCnPlayerSkillInput(state,{kind:'key',isPress:false,forbidden:true}).callback).toBe('key-up');
});
