import {it,expect} from 'vitest';
import source from '../../data/generated/cn-character-sources/cnCharacterSource_108002.json';
import {compileCnEnemyAttributes,resolveCnEnemyAttribute,bindCnEnemyDamagePacket,inspectCnEnemyDamageAttributes} from '../../simulation/mechanics/cnEnemyAttributes';
const enemy=source.summonSource.enemySources['310283'];
const attributeData=source.objects.find(row=>row.data.fields.summonUnitId===310283).data.fields.attributeData;
const owner=new Map([[1,1000],[3,500],[4,600],[5,10000],[7,400],[8,15000],[229,987654]]);
const run=readOwnerAttribute=>compileCnEnemyAttributes({source:enemy,level:50,attributeData,readOwnerAttribute});
it('builds the actual Monster template and overwrites only the six specified current Owner attributes',()=>{
  const value=run(id=>owner.get(id)),attributes=new Map(value.attributes.map(row=>[row.id,row.baseValue]));
  expect(value).toMatchObject({complete:true,copiesAllOwnerAttributes:false,baseTemplateId:310283,growthTemplateId:3003050});
  expect(attributes.get(1)).toBe(1000);expect(attributes.get(5)).toBe(40000);
  expect(attributes.get(3)).toBe(500);expect(attributes.get(4)).toBe(600);expect(attributes.get(7)).toBe(400);expect(attributes.get(8)).toBe(15000);
  expect(attributes.get(229)).toBe(1);expect(attributes.get(113)).toBe(21);
  expect(value.journal.filter(row=>row.operation==='inheritance-overwrite')).toHaveLength(6);
});
it('does not replace a missing inherited value with the unrelated template or an invented zero',()=>{
  const value=run(id=>id===4?undefined:owner.get(id));
  expect(value.complete).toBe(false);expect(value.unresolvedAttributeIds).toEqual([4]);
  expect(value.attributes.some(row=>row.id===4)).toBe(false);
});
it('admits explicit non-critical reference damage without inventing missing critical or retired defense attributes',()=>{
  const snapshot=run(id=>[4,7,8].includes(id)?undefined:owner.get(id));
  expect(snapshot).toMatchObject({complete:false,unresolvedAttributeIds:[4,7,8]});
  expect(inspectCnEnemyDamageAttributes(snapshot,{nonCritical:true})).toMatchObject({complete:true,unresolvedAttributeIds:[]});
  expect(inspectCnEnemyDamageAttributes(snapshot)).toMatchObject({complete:false,unresolvedAttributeIds:[7,8]});
  const noAttack={...snapshot,attributes:snapshot.attributes.filter(row=>row.id!==1)};
  expect(inspectCnEnemyDamageAttributes(noAttack,{nonCritical:true})).toMatchObject({complete:false,unresolvedAttributeIds:[1]});
});
it('keeps the snapshot after later Owner mutation and requires the actual configured growth row',()=>{
  const values=new Map(owner),value=run(id=>values.get(id));values.set(1,9000);
  expect(value.attributes.find(row=>row.id===1).baseValue).toBe(1000);
  expect(()=>compileCnEnemyAttributes({source:enemy,level:999,attributeData,readOwnerAttribute:id=>values.get(id)})).toThrow('等级属性来源缺失');
});
it('retains raw critical damage for inheritance while ratio callers receive the native scaled value',()=>{
  const snapshot=run(id=>owner.get(id));
  expect(resolveCnEnemyAttribute({snapshot,source:enemy,attributeId:8})).toBe(15000);
  expect(resolveCnEnemyAttribute({snapshot,source:enemy,attributeId:8,isRatio:true})).toBe(1.5);
  expect(resolveCnEnemyAttribute({snapshot,source:enemy,attributeId:35})).toBe(1400000);
  expect(resolveCnEnemyAttribute({snapshot,source:enemy,attributeId:35,isRatio:true})).toBe(140);
  expect(resolveCnEnemyAttribute({snapshot,source:enemy,attributeId:5})).toBe(40000);
});
it('applies receiving-instance percent and extra buckets without rewriting the birth inheritance snapshot',()=>{
  const snapshot=run(id=>owner.get(id)),before=structuredClone(snapshot);
  const modifiers=[{kind:'battle-property',attributeId:1,bucket:'dynamicPercent',valueRaw:2500},
    {kind:'battle-property',attributeId:1,bucket:'dynamicExtra',valueRaw:20}];
  expect(resolveCnEnemyAttribute({snapshot,source:enemy,attributeId:1,modifiers})).toBe(1270);
  expect(resolveCnEnemyAttribute({snapshot,source:enemy,attributeId:3,modifiers})).toBe(500);
  expect(snapshot).toEqual(before);
});
it('binds the real Enemy panel without reapplying Owner cultivation, grade, damage bonuses or mastery',()=>{
  const attributes=run(id=>owner.get(id));
  const packet={actorId:'owner',sourceIdentity:{nativeEnemyInstanceId:'npc'},damage:{attack:9000,actorDefense:999,
    attackerLevel:99,damageUp:9,elementUp:8,penetration:.9,flatPenetration:100,criticalDamage:99,mastery:987654,
    elementPropertyId:56,criticalPolicy:'non-critical-reference',critical:false,criticalStatsSource:'protocol-attributes',
    cultivationAttributeBinding:{kind:'owner'},formulaContext:{selfActorId:'owner',sourceActorId:'owner',sourceHeroGrade:6}},
    weakness:{breakValue:999,breakValueSource:'protocol-attributes'},energy:{recoverSp:0,generalBonus:10}};
  const bound=bindCnEnemyDamagePacket(packet,{actorId:'owner',source:enemy,attributes});
  expect(bound.damage).toMatchObject({attack:1000,actorDefense:500,attackerLevel:50,criticalDamage:1.5,mastery:1,
    damageUp:0,elementUp:0,penetration:0,flatPenetration:0,formulaContext:{selfActorId:'npc',sourceActorId:'npc',sourceHeroGrade:0}});
  expect(bound.damage.criticalStatsSource).toBeUndefined();expect(bound.damage.cultivationAttributeBinding).toBeUndefined();
  expect(bound.damage.nativeEnemyAttributeBinding.copiesAllOwnerAttributes).toBe(false);
  expect(bound.weakness.breakValue).toBe(1);expect(bound.energy.generalBonus).toBe(0);
  expect(packet.damage.attack).toBe(9000);
  expect(()=>bindCnEnemyDamagePacket({...packet,energy:{recoverSp:1}},{actorId:'owner',source:enemy,attributes})).toThrow('不能授予Owner');
});
