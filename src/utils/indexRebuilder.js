import i18n from '@/locales';
import fetchWithAuth from '@/utils/fetchWithAuth';
import { BatchOperationError, batchAccessError } from '@/utils/batchProcessor';
import { requestErrorMessage } from '@/utils/requestError';

// 文件元数据留在 KV 中，浏览器只负责推进分页和显示进度。
export default class IndexRebuilder {
  constructor({ onProgress }) {
    this.onProgress = onProgress;
    this.controller = new AbortController();
  }

  abort() {
    this.controller.abort();
  }

  async request(action, body) {
    const options = { signal: this.controller.signal };
    if (body) {
      options.method = 'POST';
      options.headers = { 'Content-Type': 'application/json' };
      options.body = JSON.stringify(body);
    }

    for (let attempt = 0; ; attempt++) {
      try {
        const response = await fetchWithAuth(`/api/manage/batch/index/${action}`, options);
        const accessError = batchAccessError(response);
        if (accessError) throw accessError;
        const result = await response.json();
        if (response.ok && result.success) return result;
        const message = result.code === 'INDEX_CHANGED' ? 'rebuildChanged' : 'rebuildFailed';
        throw new BatchOperationError(i18n.global.t(`sysStatus.${message}`), result.code, response.status === 409);
      } catch (error) {
        if (options.signal.aborted) throw new BatchOperationError('', 'ABORTED');
        const failure = error instanceof BatchOperationError ? error : new BatchOperationError(
          requestErrorMessage(error, i18n.global.t('sysStatus.rebuildFailed')), 'REQUEST_FAILED', true
        );
        // 分页可按原游标重试。提交结果未知时不能重复发布，只有分块尚不可见时可以重试。
        const retryable = action === 'finalize' ? failure.code === 'INCOMPLETE' : failure.recoverable;
        if (!retryable || attempt >= 2) throw failure;
        await new Promise(resolve => setTimeout(resolve, 1100 * (attempt + 1)));
      }
    }
  }

  async rebuild() {
    this.onProgress({ phase: 'fetching', current: 0 });
    const { sessionId } = await this.request('config');
    if (!sessionId) throw new BatchOperationError(i18n.global.t('sysStatus.rebuildFailed'), 'UNSUPPORTED');

    let cursor = null;
    let totalChunks = 0;
    let totalFiles = 0;
    do {
      const page = await this.request('chunk', { sessionId, chunkId: totalChunks, cursor });
      totalChunks++;
      totalFiles += page.storedCount;
      cursor = page.nextCursor;
      this.onProgress({ phase: 'fetching', current: totalFiles });
    } while (cursor);

    this.onProgress({ phase: 'finalizing', current: totalFiles });
    const result = await this.request('finalize', { sessionId, totalChunks, totalFiles });
    return { totalFiles: result.indexedCount };
  }
}
