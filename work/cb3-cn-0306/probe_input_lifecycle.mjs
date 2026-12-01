import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { createBufferedActionInputInstance, dispatchBufferedActionInput } from '../../src/domain/actionInputSemantics.js';
const root = path.dirname(fileURLToPath(import.meta.url));
function records(name) {
  return zlib.gunzipSync(fs.readFileSync(path.join(root, 'behavior-graph-2160028-v5', name))).toString('utf8').trim().split('\n').map(JSON.parse);
}
const nodes = new Map(records('behaviors.jsonl.gz').filter(n => n.source.type === 'ConfigEventBridgeBehaviorData').map(n => [n.source.pointer, n.data.fields]));
const results = [];
for (const occurrence of records('occurrences.jsonl.gz')) {
  const fields = nodes.get(occurrence.pointer);
  if (!fields || fields.bridge.rawValue !== 0 || fields.baseOnInput || fields.inputToIndex) continue;
  if (occurrence.startFrame !== fields.startFrame || occurrence.endFrame !== fields.startFrame + fields.frameCount)
    throw new Error('source track/behavior timing disagreement');
  const instanceId = `${occurrence.control}:${occurrence.trackOccurrence}:${occurrence.lineOrdinal}:${occurrence.behaviorOrdinal}`;
  const opened = createBufferedActionInputInstance({ instanceId, startFrame: fields.startFrame,
    bufferUntilFrame: fields.frameIndex, initialReady: false });
  if (opened.status !== 'resolved') throw new Error(opened.reason);
  const input = dispatchBufferedActionInput(opened.instance, { instanceId, kind: 'input' });
  const ended = dispatchBufferedActionInput(input.instance, { instanceId, kind: 'end' });
  const late = dispatchBufferedActionInput(ended.instance, { instanceId, kind: 'update', frame: Math.max(fields.startFrame, fields.frameIndex) + 1 });
  if (late.status !== 'ignored' || late.executionFrame !== null) throw new Error('retired input executed');
  results.push({ instanceId, source: occurrence, bufferUntilFrame: fields.frameIndex,
    startFrame: fields.startFrame, firstInputExecutionFrame: input.executionFrame,
    stoppedOnEnd: true, pendingPreservedForAudit: ended.instance.buffer.ready });
}
const report = { build: '2160028', sourceWindowInstances: results.length,
  classification: 'explicit-fresh-instance-continuous-event-probe', physicalInputRoutingVerified: false,
  pooledReadyResetVerified: false, combatRuntimeReady: false, results };
fs.writeFileSync(path.join(root, 'cn-input-lifecycle.json'), JSON.stringify(report, null, 2));
console.log({ sourceWindowInstances: results.length, endedInstancesRejectedLateUpdate: results.length });
