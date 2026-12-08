import { describe,it,expect } from 'vitest';
import { evaluateCnNativeFormula } from '../../simulation/mechanics/cnNativeFormula';
import fixture from '../../../fixtures/client-intake/cn-native-formulas-2160028.json';
const constant=n=>({elementType:4,typeInt:0,customMyFloat:{_serializedValue:String(n*65536)},isFilter:false});
const operator=typeInt=>({elementType:2,typeInt});
const synthetic=formula=>({id:999999,build:'2160028',formula});
const params=()=>{const p=Array(26).fill(0);p[0]=2000;p[6]=10000;p[16]=1000;p[17]=2000;p[18]=3000;p[20]=4000;return p;};
describe('current native formula stack',()=>{
  it('executes the source formula 2 grade thresholds without a rewritten expression',()=>{
    const program=fixture.programs.find(p=>p.id===2);
    const values=[0,1,2,3,4,5,6].map(grade=>evaluateCnNativeFormula({program,parameters:params(),
      resolveProperty:item=>{if(item.typeInt===1)return 1000;if(item.typeInt===-19)return grade;throw new Error('unknown');}}).value);
    expect(values).toEqual([200,220,260,260,320,320,400]);
  });
  it('reads explicit resolved parameter overrides and rejects missing inputs',()=>{
    const program=fixture.programs.find(p=>p.id===101),parameters=params();parameters[0]=3500;
    expect(evaluateCnNativeFormula({program,parameters,resolveProperty:()=>1000}).value).toBe(350);
    expect(()=>evaluateCnNativeFormula({program,parameters:[],resolveProperty:()=>1000})).toThrow('parameter missing');
  });
  it('preserves float32 steps and native zero division diagnostics',()=>{
    expect(evaluateCnNativeFormula({program:synthetic([constant(16777216),constant(1),operator(6)]),parameters:[]}).value).toBe(16777216);
    const result=evaluateCnNativeFormula({program:synthetic([constant(7),constant(0),operator(9)]),parameters:[]});
    expect(result.value).toBe(0);expect(result.diagnostics[0].code).toBe('native-division-by-zero');
  });
  it('uses positive IF conditions, operand order and integer-converted bitwise values',()=>{
    expect(evaluateCnNativeFormula({program:synthetic([constant(-1),constant(7),constant(9),{elementType:0,typeInt:0}]),parameters:[]}).value).toBe(9);
    expect(evaluateCnNativeFormula({program:synthetic([constant(7),constant(2),operator(7)]),parameters:[]}).value).toBe(5);
    expect(evaluateCnNativeFormula({program:synthetic([constant(7.5),constant(2.5),operator(10)]),parameters:[]}).value).toBe(2);
  });
  it('does not hide malformed stacks or unbound native functions',()=>{
    for (const formula of [[operator(6)],[constant(1),constant(2)],[{elementType:0,typeInt:5}]])
      expect(()=>evaluateCnNativeFormula({program:synthetic(formula),parameters:[]})).toThrow();
  });
});
