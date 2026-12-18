export function createLogger(job, source, onProgress, stats) {
  function emit(type, message, extra = {}) {
    const percentage = stats.total > 0
      ? Math.min(100, Math.floor(100 * stats.processed / stats.total)) : null;
    onProgress?.({
      type, jobId: job.id, source, ...stats, percentage, message, ...extra,
    });
  }
  return {
    emit,
    info: (text) => emit('info', text),
    error: (text) => emit('error', text),
    progress: (text) => emit('progress', text),
    duplicate: () => { stats.duplicates++; },
  };
}
