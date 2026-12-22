import fetchWithAuth from '@/utils/fetchWithAuth';
import { requireOk } from '@/utils/requestError';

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

export async function runFileOperation(action, items, dist, progress) {
    const moving = action === 'move';
    const url = moving ? '/api/manage/batch/move' : '/api/manage/delete/batch';
    const result = { completed: 0, missing: 0, failed: [], indexPending: false, cleanupPending: false };
    try {
        for (const request of planRequests(items, dist)) {
            let offset = 0;
            let cursor = null;
            do {
                // 服务端根据部署平台决定每次处理量，收到结果后再提交下一批。
                const fileIds = request.fileIds?.slice(offset, offset + 100);
                const response = await fetchWithAuth(url, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ fileIds, folder: request.folder, cursor, dist: request.dist, paged: true }),
                });
                const body = await requireOk(response).json();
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
                    } else if (!moving && item.existed === false) {
                        result.missing++;
                    } else {
                        result.completed++;
                    }
                }
                result.indexPending ||= !!body.indexPending;
                result.cleanupPending ||= !!body.cleanupPending;
                progress(result);
                if (body.indexPending) return result;
                if (body.nextCursor && body.nextCursor === cursor) throw new Error('Folder listing did not advance');
                cursor = body.nextCursor;
                offset += body.details.length;
            } while (cursor || (request.fileIds && offset < request.fileIds.length));
        }
    } catch (error) {
        // 请求中断时无法确认当前批次的结果，刷新后由用户决定是否重新操作。
        result.interrupted = error;
    }
    return result;
}
