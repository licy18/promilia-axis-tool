import {it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {createCnElfItemAgent} from '../../simulation/mechanics/cnElfItemAgent';
const source=JSON.parse(readFileSync('src/data/generated/cn-character-sources/cnCharacterSource_107001.json','utf8')).summonSource;
const item=source.items.find(item=>item.itemType===11),profile=source.nativeElf;

it('waits for a real owner skill and keeps the source float32 born and normal timers',()=>{
  const casts=[];let slot=-1;
  const agent=createCnElfItemAgent({item,profile,bornTimeMs:0,inBattle:true,animatorAvailable:true,
    readOwnerSlot:()=>slot,readTarget:()=> 'boss',cast:cast=>casts.push(cast)});
  agent.start();agent.update(20,.02);slot=203;agent.update(40,.02);
  expect(casts).toEqual([]);slot=3;
  for(let ms=60;ms<=280;ms+=20)agent.update(ms,.02);
  expect(casts.map(cast=>[cast.slot,cast.timeMs])).toEqual([[4,60],[1,280]]);
  expect(agent.snapshot()).toMatchObject({delayBorn:false,hasTarget:true,castingSkill:false});
});

it('ignores a strong attack during ultra, restarts ultra on its real broadcast, and stops on death',()=>{
  const casts=[];
  const agent=createCnElfItemAgent({item,profile,bornTimeMs:0,inBattle:false,animatorAvailable:true,
    readOwnerSlot:()=>3,readTarget:()=> 'boss',cast:cast=>casts.push(cast)});
  agent.start();agent.update(20,.02);
  expect(agent.broadcast({eventType:0,value:3,timeMs:20})).toBe(true);
  expect(agent.broadcast({eventType:0,value:2,timeMs:40})).toBe(false);
  expect(agent.broadcast({eventType:0,value:3,timeMs:60})).toBe(true);
  agent.startDie(80);agent.update(100,.02);
  expect(agent.broadcast({eventType:0,value:3,timeMs:100})).toBe(false);
  expect(casts.map(cast=>cast.slot)).toEqual([4,3,3]);expect(agent.snapshot().dead).toBe(true);
});
