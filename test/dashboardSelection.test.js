import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('@/utils/fetchWithAuth', () => ({ default: vi.fn() }));
import fetchWithAuth from '@/utils/fetchWithAuth';
import { fileManager } from '@/utils/fileManager';
import { fileOperationError, runFileOperation } from '@/utils/dashboard/fileOperations';
import { requestErrorMessage } from '@/utils/requestError';
import { createApp, nextTick, reactive } from 'vue';
import Dashboard from '@/views/AdminDashBoard.vue';
import CustomerConfig from '@/views/CustomerConfig.vue';

let app;
afterEach(() => {
    vi.useRealTimers();
    fetchWithAuth.mockReset();
    fileManager.recentChanges.clear();
    fileManager.fileListCache = null;
    localStorage.clear();
    app?.unmount();
    app = null;
    document.body.replaceChildren();
});

describe('IP upload history', () => {
    it('only requests one page on expansion and keeps the latest sort when requests finish out of order', async () => {
        const vm = reactive({
            ...CustomerConfig.data(), ...CustomerConfig.methods,
            $t: key => key, $message: { error: vi.fn() },
        });
        const ip = '2001:db8::1';
        fetchWithAuth.mockResolvedValueOnce(Response.json([{ ip, count: 10000 }]))
            .mockResolvedValueOnce(new Response(ip));
        await vm.loadMoreData();
        await vm.loadMoreData();
        expect(fetchWithAuth).toHaveBeenCalledTimes(2);
        const [row] = vm.dealedData;
        expect(row.enable).toBe(false);

        fetchWithAuth.mockResolvedValueOnce(Response.json({ data: [{ id: 'latest' }], total: 10000 }));
        await vm.handleExpandChange(row, [row]);
        expect(row.fileRequest).toBeNull();
        await vm.handleExpandChange(row, []);
        await vm.handleExpandChange(row, [row]);
        expect(fetchWithAuth).toHaveBeenCalledTimes(3);
        expect(fetchWithAuth.mock.calls[2][0]).toContain('files?ip=2001%3Adb8%3A%3A1&start=0&count=20&order=desc');

        const previous = Promise.withResolvers();
        fetchWithAuth.mockReturnValueOnce(previous.promise)
            .mockResolvedValueOnce(Response.json({ data: [{ id: 'oldest' }], total: 10001 }));
        const pending = vm.loadFiles(row, 2);
        await vm.loadFiles(row, 1, 'ascending');
        expect(fetchWithAuth.mock.calls[3][0]).toContain('start=20&count=20&order=desc');
        expect(fetchWithAuth.mock.calls[3][1].signal.aborted).toBe(true);
        expect(fetchWithAuth.mock.calls[4][0]).toContain('start=0&count=20&order=asc');
        previous.resolve(Response.json({ data: [{ id: 'stale' }], total: 10000 }));
        await pending;
        expect(row.count).toBe(10001);
        expect(row.files).toEqual({ data: [{ id: 'oldest' }], page: 1, order: 'ascending' });

        fetchWithAuth.mockResolvedValueOnce(new Response('', { status: 503 }));
        await vm.loadFiles(row, 1, 'descending');
        expect(vm.$message.error).toHaveBeenCalledTimes(1);
        expect(row.fileOrder).toBe('ascending');
        expect(row.files.data[0].id).toBe('oldest');
        expect(row.fileRequest).toBeNull();
    });
});

describe('dashboard folder and batch operations', () => {
    it('distinguishes storage throttling, database quotas and site rate limits', async () => {
        expect(fileOperationError('STORAGE_RATE_LIMIT', 'HuggingFace')).toContain('Hugging Face');
        expect(fileOperationError('DATABASE_RATE_LIMIT')).toContain('数据库');
        expect(fileOperationError('D1_WRITE_LIMIT')).toContain('D1');
        fetchWithAuth.mockResolvedValueOnce(Response.json({ code: 'D1_READ_LIMIT' }, { status: 503 }));
        const result = await runFileOperation('delete', [{ name: 'folder', isFolder: true }], null, vi.fn());
        expect(requestErrorMessage(result.interrupted)).toContain('D1');
        const response = new Response('', { status: 429, headers: { 'cf-ray': 'test', 'Content-Type': 'text/html' } });
        expect(requestErrorMessage({ response })).toContain('Cloudflare');
    });

    it('removes only confirmed deletions before a stale refresh and accepts a new upload at the same path', async () => {
        const vm = {
            ...Dashboard.methods, pageController: new AbortController(),
            $t: key => key, $message: vi.fn(() => ({ close: vi.fn() })),
            tableData: [], currentPath: '', currentPage: 1, totalPages: 1, pageSize: 15,
        };
        const list = {
            files: ['ok', 'gone', 'failed'].map(name => ({ name, metadata: { TimeStamp: 1 } })),
            directories: ['ok'], totalCount: 4, directFileCount: 3, directFolderCount: 1, isIndexedResponse: true,
        };
        fetchWithAuth.mockResolvedValueOnce(Response.json(list));
        await vm.refreshFileList();
        const files = vm.tableData.slice(1);
        files.forEach(file => { file.selected = true; });
        const failed = { fileId: 'failed', success: false, retryable: true };
        fetchWithAuth.mockResolvedValueOnce(Response.json({
            failed: [failed], details: [
                { fileId: 'ok', success: true }, { fileId: 'gone', success: true, existed: false }, failed,
            ],
        }));
        await vm.performFileOperation('delete', files);
        expect(fetchWithAuth).toHaveBeenCalledTimes(2);
        expect(vm.tableData.map(item => [item.name, item.selected])).toEqual([['ok', false], ['failed', true]]);
        expect(vm.Number).toBe(2);
        expect(vm.directFileCount).toBe(1);
        expect(JSON.parse(localStorage.getItem(fileManager.FILE_LIST_PATH)).files.map(f => f.name)).toEqual(['failed']);
        fetchWithAuth.mockResolvedValueOnce(Response.json(list));
        await vm.refreshFileList();
        expect(vm.tableData.map(item => item.name)).toEqual(['ok', 'failed']);
        list.files[0].metadata.TimeStamp = 2;
        fetchWithAuth.mockResolvedValueOnce(Response.json(list));
        await vm.loadMoreData();
        expect(fetchWithAuth.mock.calls.at(-1)[0]).toContain('start=0');
        expect(vm.tableData.map(item => item.name)).toEqual(['ok', 'ok', 'failed']);
    });

    it('keeps partially deleted folders and drops only fully confirmed folders', async () => {
        const failed = { fileId: 'b/2', success: false };
        fetchWithAuth.mockResolvedValueOnce(Response.json({
            success: true, failed: [], details: [{ fileId: 'a/1', success: true }],
        })).mockResolvedValueOnce(Response.json({
            failed: [failed], details: [{ fileId: 'b/1', success: true }, failed],
        }));
        const result = await runFileOperation('delete', ['a', 'b'].map(name => ({ name, isFolder: true })), undefined, vi.fn());
        const page = { files: [], directories: ['a', 'b'], totalCount: 3, directFileCount: 0, indexLastUpdated: 100 };
        fileManager.updateFileListCache(page);
        fileManager.applyChanges(result, {});
        expect(fileManager.getLocalFileList().directories).toEqual(['b']);
        expect(fileManager.getLocalFileList().totalCount).toBe(1);
        expect([...result.changes.keys()]).toEqual(['a/1', 'b/1']);
    });

    it('deducts only matching files from a filtered folder view, including a stale reload', async () => {
        const query = { filters: { fileType: ['image'] } };
        const page = {
            files: [{ name: 'one.png' }], directories: ['a', 'b'], directoryCounts: { a: 1, b: 4 },
            totalCount: 6, directFileCount: 1, indexLastUpdated: 100, isIndexedResponse: true,
        };
        fetchWithAuth.mockResolvedValueOnce(Response.json(page));
        await fileManager.refreshFileList(query);
        expect(fetchWithAuth.mock.calls[0][0]).toContain('directoryCounts=true');
        const details = Array.from({ length: 10 }, (_, i) => ({ fileId: 'a/' + i, success: true }));
        fetchWithAuth.mockResolvedValueOnce(Response.json({ success: true, failed: [], details }));
        const result = await runFileOperation('delete', [{ name: 'a', isFolder: true }], undefined, vi.fn());
        fileManager.applyChanges(result, query);
        expect(fileManager.getLocalFileList()).toMatchObject({ directories: ['b'], totalCount: 5 });
        fetchWithAuth.mockResolvedValueOnce(Response.json(page));
        await fileManager.refreshFileList(query);
        expect(fileManager.getLocalFileList()).toMatchObject({ directories: ['b'], totalCount: 5 });
    });

    it('moves a selected file immediately and reconciles both folder and expanded views', async () => {
        const vm = {
            ...Dashboard.methods, pageController: new AbortController(),
            $t: key => key, $message: Object.assign(vi.fn(), { success: vi.fn() }),
            tableData: [], currentPath: '', currentPage: 1, totalPages: 1, pageSize: 15,
        };
        const page = {
            files: [{ name: 'a.png', metadata: { TimeStamp: 1 } }], directories: [],
            totalCount: 1, directFileCount: 1, directFolderCount: 0, isIndexedResponse: true,
        };
        fetchWithAuth.mockResolvedValueOnce(Response.json(page));
        await vm.refreshFileList();
        const moved = { fileId: 'a.png', newFileId: 'new/a.png', success: true };
        fetchWithAuth.mockResolvedValueOnce(Response.json({ success: true, failed: [], details: [moved] }));
        await vm.performFileOperation('move', vm.tableData, 'new');
        expect(fetchWithAuth).toHaveBeenCalledTimes(2);
        expect(vm.tableData.map(item => item.name)).toEqual(['new']);
        expect(vm.Number).toBe(1);
        fetchWithAuth.mockResolvedValueOnce(Response.json(page));
        await vm.refreshFileList();
        expect(vm.tableData.map(item => item.name)).toEqual(['new']);
        fetchWithAuth.mockResolvedValueOnce(Response.json(page));
        const expanded = await fileManager.requestPage({ recursive: true, search: 'a.png' });
        expect(expanded.files).toEqual([{ name: 'new/a.png', metadata: { TimeStamp: 1, Directory: 'new/' } }]);
    });

    it('keeps one sync toast and preserves selection until the fresh page arrives', async () => {
        vi.useFakeTimers();
        const handle = { close: vi.fn() };
        const vm = {
            ...Dashboard.methods,
            $t: key => key,
            $message: vi.fn(() => handle),
            currentPath: 'album/', searchKeywords: 'pic', searchIncludeTags: 'test',
            tableData: [], currentPage: 2, totalPages: 2,
        };
        const first = { files: [{ name: 'pic' }], isIndexedResponse: true, indexSyncing: true };
        fetchWithAuth.mockResolvedValueOnce(Response.json(first))
            .mockResolvedValueOnce(Response.json({ indexSyncing: true }))
            .mockResolvedValueOnce(Response.json({ files: [{ name: 'new' }, { name: 'pic' }], isIndexedResponse: true }));
        await vm.refreshFileList({ fast: true });
        expect(vm.loading).toBe(false);
        vm.tableData[0].selected = true;
        await vi.advanceTimersByTimeAsync(4000);
        expect(vm.tableData[0].selected).toBe(true);
        expect(vm.$message.mock.calls[0][0].message().props.state.label).toBe('dashboard.indexSyncing');
        expect(handle.close).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(6000);
        expect(vm.tableData.map(item => [item.name, item.selected])).toEqual([['new', false], ['pic', true]]);
        expect(vm.currentPage).toBe(2);
        expect(vm.$message).toHaveBeenCalledOnce();
        expect(handle.close).toHaveBeenCalledOnce();
        expect(fetchWithAuth.mock.calls.map(([url]) => new URL(url, 'https://test').searchParams.get('fast')))
            .toEqual(['true', 'sync', 'sync']);
        expect(fetchWithAuth.mock.calls.every(([url]) => url.includes('dir=album%2F') && url.includes('includeTags=test'))).toBe(true);
    });

    it('cancels a pending index refresh on navigation and ignores a late response', async () => {
        vi.useFakeTimers();
        const vm = {
            ...Dashboard.methods, $t: key => key, $message: vi.fn(() => ({ close: vi.fn() })),
            currentPath: '', tableData: [],
        };
        const pending = Promise.withResolvers();
        fetchWithAuth.mockResolvedValueOnce(Response.json({ files: [], indexSyncing: true, isIndexedResponse: true }))
            .mockReturnValueOnce(pending.promise)
            .mockResolvedValueOnce(Response.json({ files: [{ name: 'other/a' }], isIndexedResponse: true }));
        await vm.refreshFileList({ fast: true });
        await vi.advanceTimersByTimeAsync(4000);
        vm.currentPath = 'other/';
        await vm.refreshFileList();
        expect(fetchWithAuth.mock.calls[1][1].signal.aborted).toBe(true);
        expect(fetchWithAuth.mock.calls[2][0]).not.toContain('fast=');
        pending.resolve(Response.json({ files: [{ name: 'old' }], isIndexedResponse: true }));
        await vi.advanceTimersByTimeAsync(60000);
        await vm.fetchFileList();
        expect(vm.tableData.map(item => item.name)).toEqual(['other/a']);
        expect(fetchWithAuth).toHaveBeenCalledTimes(3);
    });

    it('continues a nested move and retries only failed files in their intended destination', async () => {
        const toast = { close: vi.fn() };
        const vm = {
            ...Dashboard.methods,
            pageController: new AbortController(),
            $t: key => key, $message: Object.assign(vi.fn(() => toast), { success: vi.fn() }),
            refreshFileList: vi.fn(async () => true),
            filteredTableData: [], tableData: [], currentPage: 1, totalPages: 1, pageSize: 20,
        };
        const failed = { fileId: 'a/sub/2.png', newFileId: 'to/a/sub/2.png', success: false, retryable: true };
        fetchWithAuth.mockResolvedValueOnce(Response.json({
            success: false, hasMore: true, nextCursor: 'next', failed: [], details: [{ fileId: 'a/1.png', newFileId: 'to/a/1.png', success: true }],
        })).mockResolvedValueOnce(Response.json({
            success: false, failed: [failed.fileId], details: [failed],
        }));
        fileManager.updateFileListCache({ files: [], directories: ['a'], directFileCount: 0, totalCount: 2 });
        await vm.performFileOperation('move', [{ name: 'a', isFolder: true }, { name: 'a/1.png' }], 'to');
        expect(fetchWithAuth).toHaveBeenCalledTimes(2);
        expect(JSON.parse(fetchWithAuth.mock.calls[1][1].body)).toMatchObject({ folder: 'a', cursor: 'next' });
        expect(vm.$message.success).not.toHaveBeenCalled();
        const { report } = vm.$message.mock.calls[0][0].message().props.state;
        expect(report.notes).toEqual(['dashboard.moveCount']);
        expect(report.retryLabel).toBe('dashboard.retryFiles');
        expect(vm.refreshFileList).not.toHaveBeenCalled();
        expect(vm.tableData.map(item => item.name)).toEqual(['a', 'to']);
        expect(vm.Number).toBe(2);
        fetchWithAuth.mockResolvedValueOnce(Response.json({
            success: true, failed: [], details: [{ ...failed, success: true }],
        }));
        await report.retry();
        expect(JSON.parse(fetchWithAuth.mock.calls[2][1].body)).toMatchObject({ fileIds: [failed.fileId], dist: 'to/a/sub/' });
        expect(vm.$message.success).toHaveBeenCalledOnce();
    });

    it('only sends selected failed record identities and never replays a folder delete', async () => {
        const failed = [
            { fileId: 'a/1', code: 'STORAGE_UNCONFIRMED', sourceIdentity: 'first', retryable: true },
            { fileId: 'a/2', code: 'STORAGE_CONFIG', sourceIdentity: 'second', retryable: true },
            { fileId: 'a/3', code: 'FILE_CHANGED' },
        ];
        const task = { finish: vi.fn() };
        const vm = {
            ...Dashboard.methods, pageController: new AbortController(), $t: key => key,
            performFileOperation: vi.fn(),
        };
        const report = vm.fileOperationReport('delete', { failed }, '', task);
        expect(report.items.map(item => item.canForce)).toEqual([true, true, false]);
        expect(report.force(['a/2'])).toBe(false);
        expect(task.finish.mock.calls[0][2].items.map(item => item.name)).toEqual(['a/1', 'a/3']);
        const [action, items] = vm.performFileOperation.mock.calls[0];
        fetchWithAuth.mockResolvedValueOnce(Response.json({
            success: true, failed: [], details: [{ fileId: 'a/2', success: true, existed: true }],
        }));
        const result = await runFileOperation(action, items, undefined, vi.fn());
        expect(result.completed).toBe(1);
        const [url, request] = fetchWithAuth.mock.calls[0];
        expect(url).toBe('/api/manage/delete/batch');
        expect(JSON.parse(request.body)).toEqual({ force: true, records: [{ fileId: 'a/2', sourceIdentity: 'second' }] });
    });

    it('keeps a pending report separate from a new task and clears both on navigation', async () => {
        vi.useFakeTimers();
        const handles = [];
        const vm = {
            ...Dashboard.methods,
            pageController: new AbortController(),
            $t: key => key,
            $message: vi.fn(options => {
                const handle = { close: vi.fn(), state: options.message().props.state };
                handles.push(handle);
                return handle;
            }),
            refreshFileList: vi.fn(),
        };
        vm.$message.warning = vi.fn();
        fetchWithAuth.mockResolvedValueOnce(Response.json({
            failed: ['first'], details: [{ fileId: 'first', success: false, retryable: true }],
        }));
        await vm.performFileOperation('delete', [{ name: 'first' }]);
        fetchWithAuth.mockImplementationOnce((url, { signal }) => new Promise((resolve, reject) => {
            signal.addEventListener('abort', () => reject(signal.reason));
        }));
        const pending = vm.performFileOperation('delete', [{ name: 'second' }]);
        expect(handles).toHaveLength(1);
        await vi.advanceTimersByTimeAsync(350);
        expect(handles).toHaveLength(2);
        expect(handles[0].state.report.retry()).toBe(false);
        expect(fetchWithAuth).toHaveBeenCalledTimes(2);
        vm.pageController.abort();
        vm.operationController.abort();
        await pending;
        expect(handles[0].close).toHaveBeenCalledOnce();
        expect(handles[1].close).toHaveBeenCalledOnce();
        expect(vm.refreshFileList).toHaveBeenCalledOnce();
    });

    it('times out a stalled folder page without replaying it or losing confirmed progress', async () => {
        vi.useFakeTimers();
        const progress = vi.fn();
        fetchWithAuth.mockResolvedValueOnce(Response.json({
            success: false, hasMore: true, nextCursor: 'next', failed: [], details: [{ fileId: 'a/1', success: true }],
        })).mockImplementationOnce((url, { signal }) => new Promise((resolve, reject) => {
            signal.addEventListener('abort', () => reject(signal.reason));
        }));
        const pending = runFileOperation('delete', [{ name: 'a', isFolder: true }], undefined, progress);
        await vi.advanceTimersByTimeAsync(90_000);
        expect(await pending).toMatchObject({ completed: 1, interrupted: { name: 'TimeoutError' } });
        expect(progress.mock.calls).toEqual([[0, null], [1, null]]);
        expect(fetchWithAuth).toHaveBeenCalledTimes(2);
    });

    it('stops on rate limiting without repeating completed deletions or counting missing files', async () => {
        fetchWithAuth.mockResolvedValueOnce(Response.json({
            success: false, hasMore: true, failed: [],
            details: [{ fileId: '1', success: true, existed: true }, { fileId: '2', success: true, existed: false }],
        })).mockResolvedValueOnce(new Response('', { status: 429 }));
        const result = await runFileOperation('delete', ['1', '2', '3'].map(name => ({ name })), undefined, vi.fn());
        expect(result).toMatchObject({ completed: 1, missing: 1, interrupted: { code: 'RATE_LIMITED' } });
        expect(JSON.parse(fetchWithAuth.mock.calls[1][1].body).fileIds).toEqual(['3']);
        expect(fetchWithAuth).toHaveBeenCalledTimes(2);
    });
});

function mountSelection(files) {
    const host = document.createElement('div');
    document.body.append(host);
    app = createApp({
        data: () => ({ tableData: files, selectedFiles: [] }),
        computed: { selectedTableFiles: Dashboard.computed.selectedTableFiles },
        watch: { selectedTableFiles: Dashboard.watch.selectedTableFiles },
        render: () => null,
    });
    return app.mount(host);
}

const file = name => ({ name, selected: false, metadata: { Tags: ['photo'] } });

describe('dashboard selected files', () => {
    it('preserves selection order across pages, deselection, and re-selection', async () => {
        const vm = mountSelection([file('first'), file('second'), file('third')]);
        vm.tableData[2].selected = true;
        await nextTick();
        vm.tableData[0].selected = true;
        await nextTick();
        vm.tableData[1].selected = true;
        await nextTick();
        expect(vm.selectedFiles.map(item => item.name)).toEqual(['third', 'first', 'second']);

        vm.tableData[0].selected = false;
        await nextTick();
        vm.tableData[0].selected = true;
        await nextTick();
        expect(vm.selectedFiles.map(item => item.name)).toEqual(['third', 'second', 'first']);
    });

    it('drops removed records, uses replacement records, and distinguishes folders from files', async () => {
        const vm = mountSelection([file('same'), { ...file('same'), isFolder: true }]);
        vm.tableData.forEach(item => { item.selected = true; });
        await nextTick();
        expect(vm.selectedFiles).toHaveLength(2);

        vm.tableData.splice(0, 1);
        await nextTick();
        expect(vm.selectedFiles).toEqual([vm.tableData[0]]);
        const oldFolder = vm.selectedFiles[0];
        vm.tableData = [{ ...file('same'), isFolder: true, selected: true }, file('new')];
        await nextTick();
        expect(vm.selectedFiles).toEqual([vm.tableData[0]]);
        expect(vm.selectedFiles[0]).not.toBe(oldFolder);

        vm.tableData.forEach(item => { item.selected = false; });
        await nextTick();
        expect(vm.selectedFiles).toEqual([]);
    });

    it('does not traverse metadata when selecting or rebuild selection after metadata and preview edits', async () => {
        let metadataReads = 0;
        const entry = file('image');
        Object.defineProperty(entry.metadata, 'details', {
            enumerable: true,
            get() { metadataReads++; return { channel: 'S3' }; },
        });
        const vm = mountSelection([entry]);
        vm.tableData[0].selected = true;
        await nextTick();
        expect(metadataReads).toBe(0);

        const selection = vm.selectedFiles;
        vm.tableData[0].metadata.Tags.push('updated');
        vm.tableData[0].previewSrcList = ['first.svg', 'second.svg'];
        await nextTick();
        expect(vm.selectedFiles).toBe(selection);
        expect(vm.selectedFiles[0].metadata.Tags).toEqual(['photo', 'updated']);
    });
});
