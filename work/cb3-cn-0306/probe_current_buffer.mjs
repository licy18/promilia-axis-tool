// Explicit event-order probes using current source thresholds and shared scheduler.
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { stepBufferedActionInput } from '../../src/domain/actionInputSemantics.js';
const root = path.dirname(fileURLToPath(import.meta.url));
const lines = zlib.gunzipSync(fs.readFileSync(path.join(root, 'behavior-graph-2160028-v5/behaviors.jsonl.gz'))).toString('utf8').trim().split('\n');
const results = [];
for (const line of lines) {
  const node = JSON.parse(line);
  if (node.source.type !== 'ConfigEventBridgeBehaviorData') continue;
  const fields = node.data.fields;
  if (fields.bridge?.rawValue !== 0 || fields.baseOnInput || fields.inputToIndex) continue;
  const threshold = fields.frameIndex;
  if (!Number.isInteger(threshold) || threshold < 0) continue;
  const scenarios = [
    { name: 'input-before-threshold-update', observed: threshold - 1, events: [{ kind: 'input' }, { kind: 'update', frame: threshold }], expected: threshold },
    { name: 'input-after-threshold-update', observed: threshold, events: [{ kind: 'input' }, { kind: 'update', frame: threshold + 1 }], expected: null },
    { name: 'new-input-after-threshold', observed: threshold + 1, events: [{ kind: 'input' }], expected: threshold + 1 },
  ].filter(scenario => scenario.observed >= 0);
  const probes = scenarios.map(({ name, observed, events, expected }) => {
    let state = { currentFrame: observed, bufferUntilFrame: threshold, ready: false };
    const executions = [];
    for (const event of events) {
      const result = stepBufferedActionInput(state, event);
      if (result.status !== 'resolved') throw new Error(result.reason);
      state = result.state;
      if (result.executionFrame !== null) executions.push(result.executionFrame);
    }
    if (JSON.stringify(executions) !== JSON.stringify(expected === null ? [] : [expected])) throw new Error('native boundary mismatch');
    return { name, events, executions, finalState: state };
  });
  results.push({ source: node.source, threshold, probes });
}
const probeCount = results.reduce((sum, result) => sum + result.probes.length, 0);
const report = { build: '2160028', sourceThresholds: results.length, passedEventOrderProbes: probeCount,
  classification: 'explicit-event-order-diagnostic', observedInGame: false, combatRuntimeReady: false,
  source: 'behavior-graph-2160028-v5', results };
fs.writeFileSync(path.join(root, 'cn-buffer-event-probes.json'), JSON.stringify(report, null, 2));
console.log({ sourceThresholds: results.length, passedEventOrderProbes: probeCount });
