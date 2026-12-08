const databaseName = 'promilia-recovered-battles';
const storeName = 'reports';

async function accessCapturedReport(mode, access, indexedDB = globalThis.indexedDB) {
  if (!indexedDB) throw new Error('浏览器的本地战报存储不可用');
  const database = await new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction(storeName, mode);
      const request = access(transaction.objectStore(storeName));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error ?? new Error('本地战报读写已取消'));
    });
  } finally {
    database.close();
  }
}

export function saveCnRecoveredBattle(captureId, log) {
  return accessCapturedReport('readwrite', store => store.put(log, captureId));
}

export function loadCnRecoveredBattle(captureId) {
  return accessCapturedReport('readonly', store => store.get(captureId));
}
