export function startCnAutoSearch(seedProject, configuration, {
  onProgress, timeoutMs = 600_000,
  createWorker = () => new Worker(new URL('./cnAutoSearchWorker.js', import.meta.url), { type: 'module' }),
} = {}) {
  const worker = createWorker();
  let active = true;
  let timer;
  let resolveJob, rejectJob;
  const promise = new Promise((resolve, reject) => { resolveJob = resolve; rejectJob = reject; });

  function finish(error, result) {
    if (!active) return;
    active = false;
    clearTimeout(timer);
    worker.onmessage = worker.onerror = worker.onmessageerror = null;
    worker.terminate();
    if (error) rejectJob(error);
    else resolveJob(result);
  }
  function send(message) {
    try { worker.postMessage(message); }
    catch (error) { finish(error); }
  }
  worker.onmessage = ({ data }) => {
    if (data.kind === 'progress') onProgress?.(data.state);
    if (data.kind === 'result') finish(null, data.report);
    if (data.kind === 'error') finish(new Error(data.message));
  };
  worker.onerror = event => {
    event.preventDefault?.();
    finish(new Error(event.message || '搜轴后台启动失败'));
  };
  worker.onmessageerror = () => finish(new Error('搜轴后台返回的数据无法读取'));
  timer = setTimeout(() => finish(new Error('搜轴超过 10 分钟，已停止后台任务')), timeoutMs);
  send({ kind: 'search', seedProject, configuration });
  return {
    promise,
    stop: () => { if (active) send({ kind: 'stop' }); },
    cancel: () => finish(new DOMException('已关闭搜轴', 'AbortError')),
  };
}
