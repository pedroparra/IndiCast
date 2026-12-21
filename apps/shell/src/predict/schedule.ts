/**
 * Trabajo de fondo que no compite con lo urgente (add-search-prediction, D5). `scheduler.postTask`
 * con prioridad `background` donde existe; si no, `setTimeout(…, 0)`, que solo lo saca del turno actual.
 */
export function background(task: () => void, signal?: AbortSignal): void {
  if ('scheduler' in globalThis && typeof scheduler.postTask === 'function') {
    scheduler
      .postTask(task, { priority: 'background', ...(signal ? { signal } : {}) })
      .catch(() => undefined);
    return;
  }
  setTimeout(() => {
    if (!signal?.aborted) task();
  }, 0);
}
