import fetchWithAuth from '@/utils/fetchWithAuth';
import { databaseErrorMessage, requireOk } from '@/utils/requestError';
import i18n from '@/locales';

export function fileOperationError(code, channel) {
    const message = databaseErrorMessage(code);
    if (message) return message;
    if (code === 'STORAGE_RATE_LIMIT' && channel) {
        const name = { HuggingFace: 'Hugging Face', CloudflareR2: 'Cloudflare R2' }[channel] || channel;
        return i18n.global.t('dashboard.fileError.CHANNEL_RATE_LIMIT', { channel: name });
    }
    const key = 'dashboard.fileError.' + code;
    return i18n.global.t(i18n.global.te(key) ? key : 'dashboard.fileError.FAILED');
}

function planRequests(items, dist) {
    const folders = new Set(items.filter(item => item.isFolder).map(item => item.name));
    const groups = new Map();
    const requests = [];
    for (const item of items) {
        // 选中的父目录已涵盖其下的文件和子目录。
        const parts = item.name.split('/');
        parts.pop();
        let covered = false;
        while (parts.length) {
            if (folders.has(parts.join('/'))) {
                covered = true;
                break;
            }
            parts.pop();
        }
        if (covered) continue;
        const target = item.dist ?? dist;
        if (item.isFolder) {
            requests.push({ folder: item.name, dist: target });
        } else if (item.separate) {
            requests.push({ fileIds: [item.name], dist: target });
        } else {
            if (!groups.has(target)) groups.set(target, new Set());
            groups.get(target).add(item.name);
        }
    }
    for (const [target, ids] of groups) {
        requests.push({ fileIds: [...ids], dist: target });
    }
    return requests;
}

async function submitPage(url, payload, controller) {
    // 超时只停止等待当前批次，服务端可能已经处理了部分文件。
    const timer = setTimeout(() => controller.abort(new DOMException('Batch timed out', 'TimeoutError')), 90_000);
    try {
        const response = await fetchWithAuth(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
            signal: controller.signal,
        });
        if (response.status === 503 && response.headers.get('content-type')?.includes('application/json')) {
            const { code } = await response.json();
            if (databaseErrorMessage(code)) throw Object.assign(new Error(code), { code });
        }
        return await requireOk(response).json();
    } finally {
        clearTimeout(timer);
    }
}

export async function runFileOperation(action, items, dist, progress, controller = new AbortController()) {
    const moving = action === 'move';
    const recordsOnly = action === 'deleteRecords';
    const url = moving ? '/api/manage/batch/move' : '/api/manage/delete/batch';
    const result = { completed: 0, missing: 0, failed: [], indexPending: false, cleanupPending: false };
    // 以服务端确认的实际路径为准，删除的目标为空。
    result.changes = new Map();
    result.folderChanges = new Map();
    try {
        // 强制清理只传失败时返回的文件和版本，绝不重新展开目录。
        const requests = recordsOnly ? [{ fileIds: items.map(item => item.fileId) }] : planRequests(items, dist);
        const total = requests.some(request => request.folder)
            ? null
            : requests.reduce((count, request) => count + request.fileIds.length, 0);
        let processed = 0;
        progress(processed, total);
        for (const request of requests) {
            let offset = 0;
            let cursor = null;
            const folder = request.folder ? { count: 0, complete: false } : null;
            if (folder) result.folderChanges.set(request.folder, folder);
            do {
                // 服务端根据部署平台决定每次处理量，收到结果后再提交下一批。
                const fileIds = request.fileIds?.slice(offset, offset + 100);
                const body = await submitPage(url, recordsOnly ? { force: true, records: items.slice(offset, offset + 100) } : {
                    fileIds, folder: request.folder, cursor, dist: request.dist, paged: true,
                }, controller);
                if (!Array.isArray(body.details) || !Array.isArray(body.failed)
                    || body.failed.length !== body.details.filter(item => item.success !== true).length
                    || (body.success !== true && !body.failed.length && !body.hasMore && !body.indexPending && !body.cleanupPending)) {
                    throw new Error('Invalid operation response');
                }
                if (request.folder && body.hasMore && !body.nextCursor) throw new Error('Missing folder cursor');
                if (fileIds && (!body.details.length || body.details.some((item, i) => item.fileId !== fileIds[i]))) {
                    throw new Error('Unexpected batch result');
                }
                if (request.folder && !body.details.length && !cursor && !body.nextCursor) {
                    result.failed.push({ fileId: request.folder, error: 'EMPTY' });
                }
                for (const item of body.details) {
                    if (item.success !== true) {
                        result.failed.push(item);
                    } else {
                        result.changes.set(item.fileId, item.newFileId ?? null);
                        if (folder) {
                            folder.count++;
                            if (item.newFileId && !folder.destination) {
                                const relative = item.fileId.slice(request.folder.length);
                                folder.destination = item.newFileId.slice(0, -relative.length);
                            }
                        }
                        if (!moving && item.existed === false) result.missing++;
                        else result.completed++;
                    }
                }
                result.indexPending ||= !!body.indexPending;
                result.cleanupPending ||= !!body.cleanupPending;
                processed += body.details.length;
                progress(processed, total);
                if (body.nextCursor && body.nextCursor === cursor) throw new Error('Folder listing did not advance');
                cursor = body.nextCursor;
                offset += body.details.length;
                if (body.indexPending) break;
            } while (cursor || (request.fileIds && offset < request.fileIds.length));
            // 最后一页也已确认，且没有失败项，才能移除整个目录。
            if (folder) folder.complete = !cursor && offset > 0 && folder.count === offset;
            if (result.indexPending) return result;
        }
    } catch (error) {
        // 请求中断时无法确认当前批次的结果，刷新后由用户决定是否重新操作。
        result.interrupted = controller.signal.reason || error;
    }
    return result;
}
