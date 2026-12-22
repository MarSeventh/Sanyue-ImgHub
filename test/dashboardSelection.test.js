import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('@/utils/fetchWithAuth', () => ({ default: vi.fn() }));
import fetchWithAuth from '@/utils/fetchWithAuth';
import { runFileOperation } from '@/utils/dashboard/fileOperations';
import { createApp, nextTick } from 'vue';
import Dashboard from '@/views/AdminDashBoard.vue';

let app;
afterEach(() => {
    vi.useRealTimers();
    fetchWithAuth.mockReset();
    app?.unmount();
    app = null;
    document.body.replaceChildren();
});

describe('dashboard folder and batch operations', () => {
    it('continues a nested move and retries only failed files in their intended destination', async () => {
        const toast = { close: vi.fn() };
        const vm = {
            ...Dashboard.methods,
            $t: key => key, $message: Object.assign(vi.fn(() => toast), { success: vi.fn() }),
            refreshFileList: vi.fn(async () => true),
            filteredTableData: [], currentPage: 1, pageSize: 20,
        };
        const failed = { fileId: 'a/sub/2.png', newFileId: 'to/a/sub/2.png', success: false, retryable: true };
        fetchWithAuth.mockResolvedValueOnce(Response.json({
            success: false, hasMore: true, nextCursor: 'next', failed: [], details: [{ fileId: 'a/1.png', success: true }],
        })).mockResolvedValueOnce(Response.json({
            success: false, failed: [failed.fileId], details: [failed],
        }));
        await vm.performFileOperation('move', [{ name: 'a', isFolder: true }, { name: 'a/1.png' }], 'to');
        expect(fetchWithAuth).toHaveBeenCalledTimes(2);
        expect(JSON.parse(fetchWithAuth.mock.calls[1][1].body)).toMatchObject({ folder: 'a', cursor: 'next' });
        expect(vm.$message.success).not.toHaveBeenCalled();
        expect(toast.close).toHaveBeenCalledOnce();
        expect(vm.operationReport.completed).toBe(1);
        expect(vm.refreshFileList).toHaveBeenCalledTimes(1);
        fetchWithAuth.mockResolvedValueOnce(Response.json({
            success: true, failed: [], details: [{ ...failed, success: true }],
        }));
        await vm.retryFileOperation();
        expect(JSON.parse(fetchWithAuth.mock.calls[2][1].body)).toMatchObject({ fileIds: [failed.fileId], dist: 'to/a/sub/' });
        expect(vm.$message.success).toHaveBeenCalledOnce();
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
