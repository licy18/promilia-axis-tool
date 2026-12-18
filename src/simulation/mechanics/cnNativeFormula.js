// InnerCalculate / CalcByOperator are shared by the audited CN builds.
import {isCnRuntimeBuild} from '../compiler/cnSourceSnapshot';

const f=Math.fround;
function finite(value) {
  if (typeof value!=='number'||!Number.isFinite(value)||!Number.isFinite(f(value)))
    throw new TypeError('CN native formula requires finite float operands');
  return f(value);
}
function int32(value) {
  const n=Math.trunc(value);
  if (n < -2147483648 || n > 2147483647) throw new RangeError('CN bitwise operand outside int32');
  return n;
}
export function evaluateCnNativeFormula({program,parameters,resolveProperty}) {
  if (!isCnRuntimeBuild(program?.build)||!Number.isSafeInteger(program.id)||
      !Array.isArray(program.formula)||!program.formula.length||!Array.isArray(parameters))
    throw new TypeError('current CN native formula and resolved parameter list required');
  const stack=[],trace=[],diagnostics=[];
  const pop=()=>{if (!stack.length) throw new Error('CN formula stack underflow');return stack.pop();};
  for (const [index,item] of program.formula.entries()) {
    let value;
    if (item.elementType===4) {
      if (item.isFilter) throw new Error('CN filtered constant requires entity-mask binding');
      const raw=item.customMyFloat?._serializedValue;
      if (!(typeof raw==='string'&&/^-?\d+$/.test(raw))&&!Number.isSafeInteger(raw))
        throw new TypeError('CN formula constant must preserve its integer source');
      const integer=BigInt(raw);
      if (integer>9007199254740991n || integer< -9007199254740991n) throw new RangeError('CN constant conversion outside verified range');
      value=f(Number(integer)/65536);
    } else if (item.elementType===3) {
      if (!Number.isInteger(item.typeInt)||item.typeInt<0||item.typeInt>=parameters.length ||
          !Number.isInteger(parameters[item.typeInt])) throw new Error('CN resolved formula parameter missing');
      value=f(finite(parameters[item.typeInt])*finite(item.prefix));
    } else if (item.elementType===1) {
      if (typeof resolveProperty!=='function') throw new Error('CN formula entity operand resolver missing');
      // The resolver owns native selector/prefix/filter semantics, not a map
      // of guessed name aliases. Unsupported instructions must throw.
      value=resolveProperty(item,index);
    } else if (item.elementType===2) {
      const right=pop(),left=pop();
      switch (item.typeInt) {
        case 0:value=Number(left>right);break;
        case 1:value=Number(left<right);break;
        case 2:value=Number(left===right);break;
        case 3:value=Number(left>=right);break;
        case 4:value=Number(left<=right);break;
        case 5:value=Number(left!==right);break;
        case 6:value=f(left+right);break;
        case 7:value=f(left-right);break;
        case 8:value=f(left*right);break;
        case 9:
          value=right===0?0:f(left/right);
          if (right===0) diagnostics.push({index,code:'native-division-by-zero'});
          break;
        case 10:value=f(int32(left)&int32(right));break;
        case 11:value=f(int32(left)|int32(right));break;
        default:throw new Error(`unsupported CN native operator ${item.typeInt}`);
      }
    } else if (item.elementType===0) {
      if (item.typeInt===0) {const no=pop(),yes=pop(),condition=pop();value=condition>0?yes:no;}
      else if (item.typeInt===1) value=Math.max(pop(),pop());
      else if (item.typeInt===2) value=Math.min(pop(),pop());
      else throw new Error(`unbound CN native function ${item.typeInt}`);
    } else throw new Error(`unsupported CN formula item ${item.elementType}`);
    value=finite(value);stack.push(value);trace.push({index,itemType:item.elementType,code:item.typeInt,value,stackDepth:stack.length});
  }
  if (stack.length!==1) throw new Error('CN native formula must leave exactly one stack value');
  return {value:stack[0],formulaId:program.id,trace,diagnostics};
}
