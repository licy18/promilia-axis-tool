import { Worker } from 'node:worker_threads';

export function createCnSearchWorkerPool({ concurrency = 1, createEvaluator, workerUrl, workerData }) {
  if (!Number.isSafeInteger(concurrency) || concurrency < 1) throw new Error('concurrency 需要为正整数');
  if (concurrency === 1) {
    let evaluator;
    let closed = false;
    return {
      async evaluateBatch(axes) {
        if (closed) throw new Error('搜索 Worker 池已关闭');
        evaluator ??= createEvaluator();
        const evaluate = await evaluator;
        if (closed) throw new Error('搜索 Worker 池已关闭');
        return axes.map(evaluate);
      },
      async close() { closed = true; },
    };
  }
  const queue = [];
  const workers = [];
  let failure;
  let shutdown;
  function fail(error) {
    if (failure) return;
    failure = error;
    for (const job of queue.splice(0)) job.reject(error);
    for (const state of workers) {
      state.job?.reject(error);
      state.job = null;
    }
    shutdown = Promise.all(workers.map(({ worker }) => worker.terminate())).then(() => {});
    // Failure can start shutdown before anyone calls close().
    void shutdown.catch(() => {});
  }
  function dispatch(state) {
    if (failure || state.job || !queue.length) return;
    state.job = queue.shift();
    try { state.worker.postMessage(state.job.actions); }
    catch (error) { fail(error); }
  }
  try {
    for (let index = 0; index < concurrency; index++) {
      const worker = new Worker(workerUrl, { workerData });
      const state = { worker, job: null };
      workers.push(state);
      worker.on('message', result => {
        if (!state.job) return;
        state.job.resolve(result);
        state.job = null;
        dispatch(state);
      });
      worker.on('error', fail);
      worker.on('exit', code => fail(new Error(`搜索 Worker 提前退出（${code}）`)));
    }
  } catch (error) {
    fail(error);
    throw error;
  }
  return {
    evaluateBatch(axes) {
      if (failure) return Promise.reject(failure);
      const results = axes.map(actions => new Promise((resolve, reject) => queue.push({ actions, resolve, reject })));
      workers.forEach(dispatch);
      return Promise.all(results);
    },
    close() {
      fail(new Error('搜索 Worker 池已关闭'));
      return shutdown;
    },
  };
}
