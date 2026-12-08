import { parseWorkbenchProjectFile } from './workbenchDraftStorage';
import { parseWorkbenchProjectPng } from './workbenchPngProject';
import { parseWorkbenchRuntimeSampleCaptureFile } from './workbenchRuntimeSampleCapture';
import { validateWorkbenchAnalysisReport } from './workbenchAnalysisReport';
import { parseWorkbenchAnalysisReportPng } from './workbenchAnalysisReportPng';
import { isPngSource } from '../utils/pngMetadata';
import {parseCnHeadlessReport,parseCnHeadlessInput} from './cnHeadlessReport';

export const WORKBENCH_PROJECT_FILE_RESULT_KINDS = Object.freeze({
  PROJECT: 'project',
  MACHINE_AXIS: 'machine-axis',
  ANALYSIS_REPORT: 'analysis-report',
  CN_REPORT: 'cn-report',
  CN_INPUT: 'cn-input',
  CN_RECOVERED_BATTLE: 'cn-recovered-battle',
  RUNTIME_CAPTURE: 'runtime-capture',
  INVALID: 'invalid',
});

export const WORKBENCH_PROJECT_FILE_SOURCE_KINDS = Object.freeze({
  JSON: 'json',
  PNG: 'png',
});

export async function receiveWorkbenchProjectFile(
  file,
  { allowRuntimeCapture = true, source = 'picker' } = {}
) {
  if (!file || typeof file.text !== 'function') {
    return createInvalidResult('missing-file');
  }

  const fileName = String(file.name ?? '');
  const png = await isWorkbenchProjectPngFile(file);
  if (png) {
    const draft = await parseWorkbenchProjectPng(file);
    if (draft) {
      return {
        kind: WORKBENCH_PROJECT_FILE_RESULT_KINDS.PROJECT,
        sourceKind: WORKBENCH_PROJECT_FILE_SOURCE_KINDS.PNG,
        fileName,
        draft,
        statusText:
          source === 'drop' ? '已从拖放恢复 PNG 项目' : '已从 PNG 导入项目',
      };
    }
    const analysisReport = await parseWorkbenchAnalysisReportPng(file);
    if (analysisReport) {
      return {
        kind: WORKBENCH_PROJECT_FILE_RESULT_KINDS.ANALYSIS_REPORT,
        sourceKind: WORKBENCH_PROJECT_FILE_SOURCE_KINDS.PNG,
        fileName,
        ...analysisReport,
        statusText:
          source === 'drop'
            ? '已从拖放打开 PNG 分析报告'
            : '已打开 PNG 分析报告',
      };
    }
    return createInvalidResult('png-metadata-missing', fileName);
  }

  if (source !== 'picker' && !isWorkbenchProjectTextFile(file)) {
    return createInvalidResult('unsupported-file', fileName);
  }

  const rawFile = await file.text();
  const payload = readProjectJson(rawFile);
  if (payload?.format === 'promilia-battle-recovery') {
    const { parseCnWorkbenchBattleReport } = await import('./cnRecoveredAbyssRounds');
    const catalog = payload.battle?.mode === 'recording'
      ? (await import('../data/cnCurrentPlanningCatalog')).CN_CURRENT_PLANNING_CATALOG : null;
    return { kind: WORKBENCH_PROJECT_FILE_RESULT_KINDS.CN_RECOVERED_BATTLE, sourceKind: 'json', fileName,
      log: parseCnWorkbenchBattleReport(payload, catalog) };
  }
  const cnInput=parseCnHeadlessInput(payload);
  if(cnInput) return {kind:WORKBENCH_PROJECT_FILE_RESULT_KINDS.CN_INPUT,sourceKind:'json',fileName,input:cnInput,statusText:'正在计算三测输入'};
  const cnReport=parseCnHeadlessReport(payload);
  if(cnReport) return {kind:WORKBENCH_PROJECT_FILE_RESULT_KINDS.CN_REPORT,sourceKind:'json',fileName,report:cnReport,statusText:'已打开三测战斗报告'};
  const machineAxis = payload?.contractName === 'AzPrMachineAxis' ? payload : null;
  if (machineAxis) {
    return {
      kind: WORKBENCH_PROJECT_FILE_RESULT_KINDS.MACHINE_AXIS,
      sourceKind: WORKBENCH_PROJECT_FILE_SOURCE_KINDS.JSON,
      fileName,
      contract: machineAxis,
      statusText:
        source === 'drop'
          ? '已从拖放导入 Machine Axis'
          : '已导入 Machine Axis',
    };
  }
  const draft = parseWorkbenchProjectFile(rawFile);
  if (draft) {
    return {
      kind: WORKBENCH_PROJECT_FILE_RESULT_KINDS.PROJECT,
      sourceKind: WORKBENCH_PROJECT_FILE_SOURCE_KINDS.JSON,
      fileName,
      draft,
      statusText: source === 'drop' ? '已从拖放恢复 JSON 项目' : '已导入项目',
    };
  }

  const analysisReport = validateWorkbenchAnalysisReport(rawFile);
  if (analysisReport) {
    return {
      kind: WORKBENCH_PROJECT_FILE_RESULT_KINDS.ANALYSIS_REPORT,
      sourceKind: WORKBENCH_PROJECT_FILE_SOURCE_KINDS.JSON,
      fileName,
      ...analysisReport,
      statusText: source === 'drop' ? '已从拖放打开分析报告' : '已打开分析报告',
    };
  }

  if (allowRuntimeCapture) {
    const runtimeSampleFile = parseWorkbenchRuntimeSampleCaptureFile(rawFile);
    if (runtimeSampleFile) {
      return {
        kind: WORKBENCH_PROJECT_FILE_RESULT_KINDS.RUNTIME_CAPTURE,
        sourceKind: WORKBENCH_PROJECT_FILE_SOURCE_KINDS.JSON,
        fileName,
        captures: runtimeSampleFile.captures,
      };
    }
  }

  return createInvalidResult('invalid-project', fileName);
}

export async function processWorkbenchProjectFile(
  file,
  {
    source = 'picker',
    onProject = () => {},
    onMachineAxis = () => {},
    onAnalysisReport = () => {},
    onCnReport = () => {},
    onCnInput = () => {},
    onCnRecoveredBattle = () => {},
    onRuntimeCapture = () => {},
    onStatus = () => {},
    isCurrent = () => true,
  } = {}
) {
  try {
    const result = await receiveWorkbenchProjectFile(file, { source });
    if(!isCurrent()) return false;
    if(result.kind===WORKBENCH_PROJECT_FILE_RESULT_KINDS.CN_INPUT) return (await onCnInput(result.input,result.fileName))!==false;
    if(result.kind===WORKBENCH_PROJECT_FILE_RESULT_KINDS.CN_REPORT) return (await onCnReport(result.report,result.statusText))!==false;
    if (result.kind === WORKBENCH_PROJECT_FILE_RESULT_KINDS.CN_RECOVERED_BATTLE) {
      return (await onCnRecoveredBattle(result.log, isCurrent)) !== false;
    }
    if (result.kind === WORKBENCH_PROJECT_FILE_RESULT_KINDS.PROJECT) {
      const accepted = await onProject(result.draft, result.statusText);
      return accepted !== false;
    }
    if (result.kind === WORKBENCH_PROJECT_FILE_RESULT_KINDS.MACHINE_AXIS) {
      const accepted = await onMachineAxis(
        result.contract,
        result.statusText
      );
      return accepted !== false;
    }
    if (result.kind === WORKBENCH_PROJECT_FILE_RESULT_KINDS.ANALYSIS_REPORT) {
      const accepted = await onAnalysisReport(
        result.report,
        result.validation,
        result.statusText
      );
      return accepted !== false;
    }
    if (result.kind === WORKBENCH_PROJECT_FILE_RESULT_KINDS.RUNTIME_CAPTURE) {
      await onRuntimeCapture(result.captures);
      return true;
    }
    onStatus(result.statusText);
  } catch {
    if(isCurrent()) onStatus('导入失败');
  }
  return false;
}

function readProjectJson(rawFile) {
  try {
    return JSON.parse(rawFile.replace(/^\uFEFF/, ''));
  } catch {
    return null;
  }
}

export function isWorkbenchProjectTextFile(file) {
  const fileName = String(file?.name ?? '').toLowerCase();
  const mimeType = String(file?.type ?? '').toLowerCase();
  return (
    fileName.endsWith('.json') ||
    fileName.endsWith('.jsonl') ||
    fileName.endsWith('.ndjson') ||
    mimeType === 'application/json' ||
    mimeType === 'application/x-ndjson' ||
    mimeType === 'application/ndjson'
  );
}

export function createWorkbenchProjectDropController({
  target = globalThis.window,
  onActiveChange = () => {},
  onFiles = () => {},
} = {}) {
  let dragDepth = 0;
  let mounted = false;

  function setActive(active) {
    onActiveChange(Boolean(active));
  }

  function reset() {
    dragDepth = 0;
    setActive(false);
  }

  function hasFiles(event) {
    return Array.from(event?.dataTransfer?.types ?? []).includes('Files');
  }

  function onDragEnter(event) {
    if (!hasFiles(event)) return;
    event.preventDefault();
    dragDepth += 1;
    setActive(true);
  }

  function onDragLeave(event) {
    if (!hasFiles(event)) return;
    event.preventDefault();
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) setActive(false);
  }

  function onDragOver(event) {
    if (!hasFiles(event)) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
  }

  function onDrop(event) {
    if (!hasFiles(event)) return;
    event.preventDefault();
    const files = Array.from(event.dataTransfer?.files ?? []);
    reset();
    void onFiles(files);
  }

  function mount() {
    if (mounted || !target?.addEventListener) return;
    mounted = true;
    target.addEventListener('dragenter', onDragEnter);
    target.addEventListener('dragleave', onDragLeave);
    target.addEventListener('dragover', onDragOver);
    target.addEventListener('drop', onDrop);
    target.addEventListener('blur', reset);
  }

  function unmount() {
    if (!mounted || !target?.removeEventListener) return;
    mounted = false;
    target.removeEventListener('dragenter', onDragEnter);
    target.removeEventListener('dragleave', onDragLeave);
    target.removeEventListener('dragover', onDragOver);
    target.removeEventListener('drop', onDrop);
    target.removeEventListener('blur', reset);
    reset();
  }

  return { mount, unmount, reset };
}

async function isWorkbenchProjectPngFile(file) {
  const fileName = String(file?.name ?? '').toLowerCase();
  const mimeType = String(file?.type ?? '').toLowerCase();
  return (
    mimeType === 'image/png' ||
    fileName.endsWith('.png') ||
    (await isPngSource(file))
  );
}

function createInvalidResult(reason, fileName = '') {
  return {
    kind: WORKBENCH_PROJECT_FILE_RESULT_KINDS.INVALID,
    reason,
    fileName,
    statusText:
      reason === 'png-metadata-missing'
        ? 'PNG 中没有有效项目或分析报告'
        : reason === 'unsupported-file'
          ? '仅支持 JSON 分析/项目文件或 PNG 项目'
          : '导入失败',
  };
}
