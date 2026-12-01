import {it,expect} from 'vitest';
import {evaluateCnElementProbability} from '../../simulation/mechanics/cnElementProbability';

it('preserves native Q16 probability boundaries and the inclusive zero sample',()=>{
  expect(evaluateCnElementProbability({probability:0,randomSample:0}).admitted).toBe(true);
  expect(evaluateCnElementProbability({probability:0,randomSample:1}).admitted).toBe(false);
  expect(evaluateCnElementProbability({probability:.1,randomSample:999}).admitted).toBe(true);
  expect(evaluateCnElementProbability({probability:.1,randomSample:1000}).admitted).toBe(false);
  expect(evaluateCnElementProbability({probability:10000,randomSample:9999}).admitted).toBe(true);
  expect(evaluateCnElementProbability({probability:-1,randomSample:0}).admitted).toBe(false);
});
it('requires a declared sample rather than inventing a successful chance',()=>{
  expect(()=>evaluateCnElementProbability({probability:.5})).toThrow('bound sample');
  expect(()=>evaluateCnElementProbability({probability:Infinity,randomSample:0})).toThrow('finite source result');
});
