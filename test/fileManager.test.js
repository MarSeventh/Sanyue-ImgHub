import { beforeEach, describe, expect, it, vi } from 'vitest';

const { fetchWithAuth, warning } = vi.hoisted(() => ({ fetchWithAuth: vi.fn(), warning: vi.fn() }));
vi.mock('@/utils/fetchWithAuth', () => ({ default: fetchWithAuth }));
vi.mock('@/utils/toast', () => ({ toast: { warning } }));
vi.mock('@/locales', () => ({ default: { global: { t: key => key } } }));

import { fileManager } from '@/utils/fileManager';
import { validateFileId } from '@/utils/fileIdValidator';
import { validateFolderPath } from '@/utils/pathValidator';

beforeEach(() => {
    localStorage.clear();
    fetchWithAuth.mockReset();
    warning.mockReset();
    fileManager.fileListCache = null;
    fileManager.recentChanges.clear();
    fileManager.storageWarningShown = false;
});

describe('file list reads', () => {
    it('loads stored records and returns separate arrays to callers', () => {
        const stored = { files: [{ name: 'a.png' }], directories: ['album'] };
        localStorage.setItem(fileManager.FILE_LIST_PATH, JSON.stringify(stored));
        const first = fileManager.getLocalFileList();
        first.files.push({ name: 'caller-only.png' });
        first.directories.splice(0);
        expect(fileManager.getLocalFileList()).toEqual(stored);
    });

    it('recovers from corrupt stored JSON', () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        localStorage.setItem(fileManager.FILE_LIST_PATH, '{');
        expect(fileManager.getLocalFileList()).toEqual({ files: [], directories: [] });
    });

    it('encodes search, tag and multi-select filters and retains server counts', async () => {
        const result = { files: [{ name: 'album/a.png' }], directories: ['album/sub'], totalCount: 10, isIndexedResponse: true };
        fetchWithAuth.mockResolvedValue(new Response(JSON.stringify(result)));
        expect(await fileManager.refreshFileList({
            dir: 'A&B+#%/', search: '  100% & b  ', includeTags: 'x,y', excludeTags: 'private', recursive: true,
            filters: { fileType: ['image', 'video'], channelName: ['S3:one'] }
        })).toBe(true);
        const [url, options] = fetchWithAuth.mock.calls[0];
        const params = new URL(url, 'https://test').searchParams;
        expect(params.get('dir')).toBe('A&B+#%/');
        expect(params.get('search')).toBe('100% & b');
        expect(params.get('includeTags')).toBe('x,y');
        expect(params.get('excludeTags')).toBe('private');
        expect(params.get('fileType')).toBe('image,video');
        expect(params.get('channelName')).toBe('S3:one');
        expect(params.get('recursive')).toBe('true');
        expect(params.get('includeDirectories')).toBe('false');
        expect(options.method).toBe('GET');
        expect(fileManager.getLocalFileList()).toEqual(result);
        expect(warning).not.toHaveBeenCalled();
    });

    it('appends later pages using the current cached file count', async () => {
        fileManager.updateFileListCache({ files: [{ name: 'first.png' }], directories: ['album'], totalCount: 2 });
        fetchWithAuth.mockResolvedValue(new Response(JSON.stringify({ files: [{ name: 'second.png' }] })));
        expect(await fileManager.loadMoreFiles({ dir: 'A&B+#%/', count: 30, recursive: true })).toBe(true);
        const params = new URL(fetchWithAuth.mock.calls[0][0], 'https://test').searchParams;
        expect(params.get('dir')).toBe('A&B+#%/');
        expect(params.get('start')).toBe('1');
        expect(params.get('count')).toBe('30');
        expect(params.get('filesOnly')).toBe('true');
        expect(params.get('recursive')).toBe('true');
        expect(params.has('includeDirectories')).toBe(false);
        expect(fileManager.getLocalFileList()).toEqual({ files: [{ name: 'first.png' }, { name: 'second.png' }], directories: ['album'], totalCount: 2 });
    });

    it('requests only filtered files after the last row and keeps the first page summary', async () => {
        const file = name => ({ name, metadata: { TimeStamp: 10 } });
        const page = {
            files: [file('a'), file('b')], totalCount: 5, directFileCount: 3,
            directories: ['sub'], directoryCounts: { sub: 2 }
        };
        fileManager.updateFileListCache(page);
        fetchWithAuth.mockResolvedValueOnce(Response.json({ files: [file('b'), file('c')] }));
        await fileManager.loadMoreFiles({ count: 1, filters: { fileType: ['image'] } });
        const params = new URL(fetchWithAuth.mock.calls[0][0], 'https://test').searchParams;
        expect(Object.fromEntries(params)).toMatchObject({
            start: '1', count: '2', filesOnly: 'true', fromTime: '10', fromId: 'b', fileType: 'image'
        });
        expect(params.has('directoryCounts')).toBe(false);
        expect(fileManager.getLocalFileList()).toEqual({ ...page, files: [file('a'), file('b'), file('c')] });
    });

    it('reloads the current range when the next page no longer starts at the cached boundary', async () => {
        const file = name => ({ name, metadata: { TimeStamp: 10 } });
        fileManager.updateFileListCache({ files: [file('a')], totalCount: 2, directFileCount: 2, directories: [] });
        const fresh = { files: [file('b'), file('c')], totalCount: 2, directFileCount: 2, directories: [] };
        fetchWithAuth.mockResolvedValueOnce(Response.json({ files: fresh.files })).mockResolvedValueOnce(Response.json(fresh));
        await fileManager.loadMoreFiles({ count: 1 });
        const params = new URL(fetchWithAuth.mock.calls[1][0], 'https://test').searchParams;
        expect(params.get('start')).toBe('0');
        expect(params.get('count')).toBe('2');
        expect(params.has('filesOnly')).toBe(false);
        expect(fileManager.getLocalFileList()).toEqual(fresh);
    });

    it('replaces a stale first page instead of appending a page from a newer index', async () => {
        fileManager.updateFileListCache({ files: [{ name: 'old' }], indexSyncing: true });
        const fresh = { files: [{ name: 'new' }, { name: 'first' }], directories: [], totalCount: 2 };
        fetchWithAuth.mockResolvedValueOnce(Response.json(fresh));
        expect(await fileManager.loadMoreFiles({ count: 1 })).toBe(true);
        const params = new URL(fetchWithAuth.mock.calls[0][0], 'https://test').searchParams;
        expect(params.get('start')).toBe('0');
        expect(params.get('count')).toBe('2');
        expect(params.has('fast')).toBe(false);
        expect(fileManager.getLocalFileList()).toEqual(fresh);
    });

    it('keeps the previous list when a refresh cannot fetch data', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const before = { files: [{ name: 'keep.png' }], directories: [] };
        fileManager.updateFileListCache(before);
        fetchWithAuth.mockRejectedValue(new TypeError('fetch failed'));
        expect(await fileManager.refreshFileList()).toBe(false);
        fetchWithAuth.mockResolvedValue(Response.json({ error: 'rate limited' }, { status: 429 }));
        await expect(fileManager.refreshFileList()).rejects.toMatchObject({ response: { status: 429 } });
        expect(fileManager.getLocalFileList()).toEqual(before);
    });

    it('warns when the backend returns an unindexed list', async () => {
        fetchWithAuth.mockResolvedValue(new Response(JSON.stringify({ files: [], directories: [], isIndexedResponse: false })));
        expect(await fileManager.refreshFileList()).toBe(true);
        expect(warning).toHaveBeenCalledWith('dashboard.indexingWarning');
    });
});

describe('delete from the frontend file cache', () => {
    it('can delete the same file twice without touching files in other folders', () => {
        fileManager.updateFileListCache({ files: [{ name: 'a.png' }, { name: 'album/a.png' }], directories: ['album'] });
        for (let attempt = 0; attempt < 2; attempt++) {
            expect(fileManager.removeFile('a.png')).toBe(true);
            expect(fileManager.getLocalFileList()).toEqual({ files: [{ name: 'album/a.png' }], directories: ['album'] });
        }
        expect(JSON.parse(localStorage.getItem(fileManager.FILE_LIST_PATH))).toEqual(fileManager.getLocalFileList());
    });

    it('removes folder contents without matching a sibling with the same prefix', () => {
        fileManager.updateFileListCache({
            files: [{ name: 'album/a.png' }, { name: 'album/nested/b.png' }, { name: 'albumish/keep.png' }],
            directories: ['album', 'albumish'],
        });
        expect(fileManager.removeFolder('album')).toBe(true);
        expect(fileManager.getLocalFileList()).toEqual({ files: [{ name: 'albumish/keep.png' }], directories: ['albumish'] });
    });
});

describe('file and folder updates', () => {
    it('adds files and folders without duplicating directory entries', () => {
        expect(fileManager.addFile({ name: 'a.png' })).toBe(true);
        expect(fileManager.addFolder('album')).toBe(true);
        expect(fileManager.addFolder('album')).toBe(false);
        expect(fileManager.getLocalFileList()).toEqual({ files: [{ name: 'a.png' }], directories: ['album'] });
    });

    it('removes moved files from the current view and adds only the destination direct folder', () => {
        fileManager.updateFileListCache({
            files: [{ name: 'a.png' }, { name: 'keep.png' }], directories: [], totalCount: 2, directFileCount: 2,
        });
        fileManager.applyChanges({ changes: new Map([['a.png', 'new/nested/a.png']]), folderChanges: new Map() }, {});
        expect(fileManager.getLocalFileList()).toMatchObject({
            files: [{ name: 'keep.png' }], directories: ['new'], totalCount: 2, directFileCount: 1, directFolderCount: 1,
        });
    });

    it('keeps new records usable in memory when localStorage is full and warns only once', () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        localStorage.setItem(fileManager.FILE_LIST_PATH, JSON.stringify({ files: [], directories: [] }));
        vi.spyOn(localStorage, 'setItem').mockImplementation(() => { throw new DOMException('Full', 'QuotaExceededError'); });
        expect(fileManager.addFile({ name: 'first.png' })).toBe(true);
        expect(fileManager.addFile({ name: 'second.png' })).toBe(true);
        expect(fileManager.getLocalFileList().files.map(file => file.name)).toEqual(['first.png', 'second.png']);
        expect(localStorage.getItem(fileManager.FILE_LIST_PATH)).toBeNull();
        expect(warning).toHaveBeenCalledTimes(1);
    });

    it.each(['', ' ', '../a.png', 'album/./a.png', './a.png', 'album//a.png', 'bad name.png', 'a?.png'])('rejects invalid rename input: %j', name => {
        expect(validateFileId(name, 'old.png').valid).toBe(false);
    });

    it('accepts nested Unicode filenames but rejects an unchanged name', () => {
        expect(validateFileId('相册/新图.png', 'old.png')).toEqual({ valid: true });
        expect(validateFileId('old.png', 'old.png').valid).toBe(false);
    });

    it.each(['relative/folder', '/a/../b', '/a/./b', '/a//b', '/bad name', '/a%2Fb'])('rejects invalid destination folders: %j', path => {
        expect(validateFolderPath(path).valid).toBe(false);
    });

    it('allows root and Unicode folders and distinguishes typing from final validation', () => {
        for (const path of ['', '/', '/相册/2026']) expect(validateFolderPath(path)).toEqual({ valid: true });
        expect(validateFolderPath('/album/.').valid).toBe(false);
        expect(validateFolderPath('/album/.', { strict: false }).valid).toBe(true);
    });
});
