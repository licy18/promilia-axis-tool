import {it,expect} from 'vitest';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_108002.json';
import {createNativeEnemySkillAdmission} from '../../simulation/mechanics/cnEnemyBehavior/native-skill-admission';
const enemy=source.summonSource.enemySources['310283'];
function setup(){
  let queries=0;
  const admission=createNativeEnemySkillAdmission({request:{policy:'source-enemy-preloaded-no-incoming-reference',sceneReference:{enemyAttacks:false}},
    world:{queryEntityDistanceSquared:({self,target})=>{queries++;return (target.position.z-self.position.z)**2;}}});
  const skill={id:31028301,slot:2,row:enemy.sourceTables.skillsub_logic.find(row=>row.skillId===31028301)};
  const args={skill,instance:{campType:'player',position:{x:0,y:0,z:0},forward:{x:0,y:0,z:1}},target:{id:'boss',position:{x:0,y:0,z:2}},source:{},context:{timeMs:0}};
  return {admission,args,queries:()=>queries};
}
it('checks real target direction and linear cast range without treating default hit as AI admission',()=>{
  const s=setup();expect(s.admission(s.args).admitted).toBe(true);
  s.args.target.position.z=-2;expect(s.admission(s.args)).toMatchObject({admitted:false,reason:'source-out-of-skill-angle'});
  s.args.target.position.z=21;expect(s.admission(s.args)).toMatchObject({admitted:false,reason:'source-out-of-skill-distance'});
  s.args.target=null;expect(s.admission(s.args)).toMatchObject({admitted:false,reason:'source-no-ai-target'});
});
it('keeps the source distance cache threshold and behind-slot angle branch',()=>{
  const s=setup();expect(s.admission(s.args).admitted).toBe(true);expect(s.queries()).toBe(1);
  s.args.target.position.z=2.001;expect(s.admission(s.args).admitted).toBe(true);expect(s.queries()).toBe(1);
  s.args.source.isAngleBehind=true;s.args.source.behindList=[2];s.args.target.position.z=-2;
  expect(s.admission(s.args).admitted).toBe(true);
});
