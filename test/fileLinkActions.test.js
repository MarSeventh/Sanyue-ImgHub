import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('@/utils/fetchWithAuth', () => ({ default: vi.fn() }));
import Dashboard from '@/views/AdminDashBoard.vue';
import fetchWithAuth from '@/utils/fetchWithAuth';

const files = [
    { name: 's3.png', metadata: { Channel: 'S3', Description: 'A sunset', S3CdnFileUrl: 'https://cdn.example/s3.png' } },
    { name: 'tg.png', metadata: { Channel: 'TelegramNew', TgFileId: 'telegram-id' } },
    { name: 'dav.png', metadata: { Channel: 'WebDAV', WebDAVPublicUrl: 'https://dav.example/dav.png' } },
    { name: 'missing.png', metadata: { Channel: 'S3' } },
    { name: 'external.png', metadata: { Channel: 'External', ExternalLink: 'https://external.example/a.png' } }
];

function context() {
    const vm = {
        rootUrl: 'https://custom.example/file/', defaultUrlFormat: 'mdUrl', defaultUrlDescription: 'title',
        defaultUrlContents: { telegram: 'tgId', s3: 's3CdnFileUrl', webdav: 'webdavPublicUrl' },
        paginatedTableData: files, selectedFiles: [],
        $t: key => key,
        $message: { success: vi.fn(), warning: vi.fn(), error: vi.fn() },
        pageController: new AbortController(),
        writeLinks: Dashboard.methods.writeLinks,
        handleBatchCopy: Dashboard.methods.handleBatchCopy
    };
    vm.generateFileLink = Dashboard.methods.generateFileLink.bind(vm);
    return vm;
}

const expected = [
    '![s3.png](https://cdn.example/s3.png)', 'telegram-id',
    '![dav.png](https://dav.example/dav.png)',
    '![missing.png](https://custom.example/file/missing.png)',
    '![external.png](https://external.example/a.png)'
];

afterEach(() => { delete document.execCommand; });

beforeEach(() => {
    localStorage.clear();
    fetchWithAuth.mockReset();
    vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn().mockResolvedValue() } });
});

describe('file management copy actions', () => {
    it('persists format and channel preferences independently and restores them on page load', () => {
        Dashboard.watch.defaultUrlFormat('htmlUrl');
        expect(Dashboard.data().defaultUrlDescription).toBe('title');
        Dashboard.watch.defaultUrlDescription('description');
        expect(Dashboard.data().defaultUrlDescription).toBe('description');
        Dashboard.watch.defaultUrlContents.handler({ telegram: 'tgId', s3: 's3CdnFileUrl', webdav: 'webdavPublicUrl' });
        expect(Dashboard.data().defaultUrlFormat).toBe('htmlUrl');
        expect(Dashboard.data().defaultUrlContents).toEqual({ telegram: 'tgId', s3: 's3CdnFileUrl', webdav: 'webdavPublicUrl' });
    });

    it('copies each single file using its channel content and the chosen format', () => {
        const vm = context();
        files.forEach((file, index) => Dashboard.methods.handleCopy.call(vm, index, file.name));
        expect(navigator.clipboard.writeText.mock.calls.map(([text]) => text)).toEqual(expected);
    });

    it('copies mixed selections and recursively fetched folders using the same preferences', async () => {
        const vm = context();
        vm.selectedFiles = [files[0], files[1], { name: 'album/', isFolder: true }];
        fetchWithAuth.mockResolvedValue(new Response(JSON.stringify({ files: files.slice(2) })));
        await Dashboard.methods.handleBatchCopy.call(vm);
        expect(navigator.clipboard.writeText).toHaveBeenCalledWith(expected.join('\n'));
        expect(fetchWithAuth).toHaveBeenCalledWith('/api/manage/list?dir=album%2F&recursive=true&count=-1', { method: 'GET', signal: vm.pageController.signal });
        expect(vm.$message.error).not.toHaveBeenCalled();
    });

    it('copies a whole folder with the same content and format choices', async () => {
        const vm = context();
        fetchWithAuth.mockResolvedValue(new Response(JSON.stringify({ files })));
        await Dashboard.methods.handleFolderCopy.call(vm, 'album/');
        expect(navigator.clipboard.writeText).toHaveBeenCalledWith(expected.join('\n'));
        expect(vm.$message.error).not.toHaveBeenCalled();
    });

    it('does not report success when both clipboard methods fail', async () => {
        const vm = context();
        vm.selectedFiles = files;
        navigator.clipboard.writeText.mockRejectedValueOnce(new Error('denied'));
        document.execCommand = vi.fn(() => false);
        await vm.handleBatchCopy();
        expect(vm.$message.success).not.toHaveBeenCalled();
        expect(vm.$message.error).toHaveBeenCalledOnce();
        expect(document.querySelector('textarea')).toBeNull();
    });

    it('keeps the clipboard fallback consistent when clipboard access is unavailable', async () => {
        const vm = context();
        vi.stubGlobal('navigator', {});
        document.execCommand = vi.fn(() => true);
        vm.selectedFiles = files;
        await Dashboard.methods.handleBatchCopy.call(vm);
        expect(document.execCommand).toHaveBeenCalledWith('copy');
        expect(vm.$message.success).toHaveBeenCalledOnce();
    });
});
