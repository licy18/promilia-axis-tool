import {qFromFloat,qFromInt} from './verifiedCombatFormulaRuntime';

// Native BeforeExecute compares sample > MyFloat(probability) * 10000.
// Preserve the Q16 boundary, values above one, and sample zero at p=0.
export function evaluateCnElementProbability({probability,randomSample}) {
  if(!Number.isFinite(probability)||!Number.isSafeInteger(randomSample)||randomSample<0||randomSample>=10000)
    throw new Error('CN element probability requires a finite source result and a bound sample in [0,10000)');
  const probabilityQ16=qFromFloat(probability),thresholdQ16=probabilityQ16*10000n;
  return {admitted:qFromInt(randomSample)<=thresholdQ16,randomSample,probability,
    probabilityQ16:probabilityQ16.toString(),thresholdQ16:thresholdQ16.toString()};
}
