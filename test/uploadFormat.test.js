import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
vi.mock('@/utils/fetchWithAuth', () => ({ default: vi.fn() }));
vi.mock('@/utils/axios', () => ({ default: vi.fn() }));
import fetchWithAuth from '@/utils/fetchWithAuth';
import axios from '@/utils/axios';
import FileFormatSettings from '@/components/config/FileFormatSettings.vue';
import SysCogUpload from '@/components/config/SysCogUpload.vue';
import UploadForm from '@/components/upload/UploadForm.vue';
import i18n from '@/locales';
import { FORMAT_GROUPS, normalizeExtensions, isValidExtension } from '@/utils/upload/fileFormat';
import { mountTemplate } from './helpers/renderTemplate';
import { settingsSnapshot } from '@/mixins/unsavedSettings';
const json = data => new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json' } });
const initial = () => ({ enabled: false, mode: 'whitelist', extensions: [] });
const blockedError = () => ({ response: { status: 400, data: { code: 'UPLOAD_FORMAT_NOT_ALLOWED' } } });
const flush = async () => { for (let i = 0; i < 8; i++) { await Promise.resolve(); await nextTick(); } };
let mounted;

beforeEach(() => { fetchWithAuth.mockReset(); axios.mockReset(); });
afterEach(() => mounted?.unmount());

describe('upload format settings', () => {
    it('shares one save action with expiry, serializes saves and stops on failure', async () => {
        let finish;
        const format = { hasUnsavedChanges: true, saveSettings: vi.fn(() => new Promise(resolve => { finish = resolve; })) };
        const expiry = { hasUnsavedChanges: true, saveSettings: vi.fn().mockResolvedValue(true) };
        const vm = { savingUploadRules: false, $refs: { fileFormatSettings: format, fileExpirySettings: expiry }, $message: { success: vi.fn() }, $t: key => key };
        const saving = SysCogUpload.methods.saveUploadRules.call(vm);
        await SysCogUpload.methods.saveUploadRules.call(vm);
        expect(format.saveSettings).toHaveBeenCalledOnce();
        expect(expiry.saveSettings).not.toHaveBeenCalled();
        finish(true);
        await saving;
        expect(expiry.saveSettings).toHaveBeenCalledWith(false);
        expect(vm.$message.success).toHaveBeenCalledOnce();
        expect(vm.savingUploadRules).toBe(false);
        format.saveSettings.mockResolvedValueOnce(false);
        expiry.saveSettings.mockClear();
        await SysCogUpload.methods.saveUploadRules.call(vm);
        expect(expiry.saveSettings).not.toHaveBeenCalled();
        expect(vm.savingUploadRules).toBe(false);
    });

    async function mount(settings = initial()) {
        fetchWithAuth.mockResolvedValueOnce(json({ fileFormat: settings }));
        mounted = mountTemplate(FileFormatSettings, 'src/components/config/FileFormatSettings.vue', {
            globals: { $message: { error: vi.fn(), success: vi.fn() } },
        });
        await flush();
        return mounted.vm;
    }

    it('adds editable groups without duplicates and rejects invalid extensions', async () => {
        const vm = await mount();
        vm.addGroup('images');
        vm.addGroup('images');
        expect(vm.settings.extensions).toEqual(FORMAT_GROUPS.images);
        vm.changeExtensions(['.JPG', 'jpg', ' PDF ', 'tar.gz']);
        expect(vm.settings.extensions).toEqual(['jpg', 'pdf', 'tar.gz']);
        vm.changeExtensions(['*.png']);
        expect(vm.settings.extensions).toEqual(['jpg', 'pdf', 'tar.gz']);
        expect(vm.$message.error).toHaveBeenCalledWith('fileFormat.invalidExtension');
        expect(normalizeExtensions(['.PNG', 'png'])).toEqual(['png']);
        expect(Object.values(FORMAT_GROUPS).flat().every(isValidExtension)).toBe(true);
    });

    it('blocks saving an enabled empty whitelist but permits an empty blacklist', async () => {
        const vm = await mount();
        fetchWithAuth.mockClear();
        vm.settings.enabled = true;
        await vm.saveSettings();
        expect(fetchWithAuth).not.toHaveBeenCalled();
        expect(vm.$message.error).toHaveBeenCalledWith('fileFormat.required');
        vm.settings.mode = 'blacklist';
        fetchWithAuth.mockResolvedValueOnce(json({ fileExpiry: { enabled: true }, cfr2: { channels: [{ name: 'latest' }] } }))
            .mockResolvedValueOnce(json({}));
        await vm.saveSettings();
        expect(JSON.parse(fetchWithAuth.mock.calls[1][1].body)).toEqual({
            fileFormat: { enabled: true, mode: 'blacklist', extensions: [] },
            fileExpiry: { enabled: true }, cfr2: { channels: [{ name: 'latest' }] },
        });
        expect(vm.hasUnsavedChanges).toBe(false);
    });

    it('preserves edits made during a save and leaves failed saves dirty', async () => {
        const vm = await mount();
        vm.settings.extensions = ['jpg'];
        const submitted = { ...vm.settings, extensions: ['jpg'] };
        let finish;
        fetchWithAuth.mockResolvedValueOnce(json({})).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
        const saving = vm.saveSettings();
        await flush();
        await vm.saveSettings();
        vm.settings.extensions.push('png');
        finish(json({}));
        await saving;
        expect(vm.savedSettingsSnapshot).toBe(settingsSnapshot(submitted));
        expect(vm.hasUnsavedChanges).toBe(true);
        fetchWithAuth.mockRejectedValueOnce(new Error('offline'));
        await vm.saveSettings();
        expect(vm.hasUnsavedChanges).toBe(true);
        expect(vm.settings.extensions).toEqual(['jpg', 'png']);
        expect(vm.saving).toBe(false);
    });
});

describe('upload format failures', () => {
    it('uploads a non-LFS Dataset file once through the selected channel without committing a reference', async () => {
        const success = { data: [{ src: '/file/photo.png' }] };
        axios.mockResolvedValueOnce({ data: { success: true, storageType: 'dataset', channelName: 'photos' } })
            .mockResolvedValueOnce({ data: { success: true, needsLfs: false, channelName: 'photos' } })
            .mockResolvedValueOnce(success);
        const file = Object.assign(new File(['test'], 'photo.png'), { uid: '1' });
        const request = { file, onError: vi.fn(), onProgress: vi.fn(), onSuccess: vi.fn() };
        const vm = {
            ...UploadForm.methods,
            fileList: [{ uid: '1', uploadChannel: 'huggingface', serverCompress: false }],
            abortControllers: new Map(), exceptionList: [], autoRetry: true,
            getFileUploadFolder: () => 'new photos', uploadNameType: 'origin', expire: '7d',
            onUploadComplete: vi.fn(),
        };
        await vm.uploadFileInChunks(request);
        expect(axios).toHaveBeenCalledTimes(3);
        const [, [preflight], [upload]] = axios.mock.calls;
        const url = new URL(upload.url, 'https://test');
        expect(url.pathname).toBe('/upload');
        expect(Object.fromEntries(url.searchParams)).toMatchObject({
            uploadChannel: 'huggingface', channelName: 'photos', autoRetry: 'false',
            uploadFolder: 'new photos', uploadNameType: 'origin', expire: '7d',
        });
        expect(upload.data.get('sha256')).toBe(preflight.data.sha256);
        expect(upload.data.get('file').name).toBe(file.name);
        expect(upload.signal).toBe(preflight.signal);
        expect(upload.withAuthCode).toBe(true);
        expect(request.onSuccess).toHaveBeenCalledWith(success, file);
        expect(vm.onUploadComplete).toHaveBeenCalledOnce();
        expect(vm.abortControllers.size).toBe(0);
    });

    it('reports a saved record with failed moderation and skips automatic reuploads from another timer', () => {
        const file = { uid: '1', name: 'photo.png' };
        const vm = {
            fileList: [{ ...file }], exceptionList: [], autoReUpload: true, maxRetryCount: 3,
            $t: i18n.global.t.bind(i18n.global), truncateFilename: name => name, $message: { error: vi.fn() },
            scheduleAutoRetry: vi.fn(), uploadFile: vi.fn(),
        };
        const data = { code: 'D1_WRITE_LIMIT', operation: 'DATABASE_LABEL', retryable: false };
        UploadForm.methods.handleError.call(vm, { response: { status: 500, data } }, file);
        expect(vm.$message.error).toHaveBeenCalledWith(expect.stringMatching(/photo.png.*已保存.*审核.*D1/));
        expect(vm.scheduleAutoRetry).not.toHaveBeenCalled();
        UploadForm.methods.retryFailedFiles.call(vm, [{ file }]);
        expect(vm.uploadFile).not.toHaveBeenCalled();
        expect(vm.exceptionList).toHaveLength(1);
    });

    it('shows the localized reason and skips automatic retries while retaining manual retry', () => {
        const file = { uid: '1', name: 'file.exe' };
        const request = { file };
        const vm = {
            fileList: [{ ...file }], exceptionList: [request], autoReUpload: true, maxRetryCount: 3,
            $t: key => key, truncateFilename: name => name, $message: { error: vi.fn() },
            scheduleAutoRetry: vi.fn(), uploadFile: vi.fn(),
        };
        UploadForm.methods.handleError.call(vm, blockedError(), file);
        expect(vm.$message.error).toHaveBeenCalledWith('uploadForm.formatNotAllowed');
        expect(vm.scheduleAutoRetry).not.toHaveBeenCalled();
        expect(vm.fileList[0].status).toBe('exception');
        vm.exceptionList = [];
        UploadForm.methods.retryFailedFiles.call(vm, [request]);
        expect(vm.uploadFile).not.toHaveBeenCalled();
        expect(vm.exceptionList).toEqual([request]);
        UploadForm.methods.retryFailedFiles.call(vm, [request], true);
        expect(vm.uploadFile).toHaveBeenCalledOnce();
        expect(vm.fileList[0].skipAutoRetry).toBe(false);
        UploadForm.methods.handleError.call(vm, new Error('offline'), file);
        expect(vm.$message.error).toHaveBeenLastCalledWith('uploadForm.uploadFailed');
        expect(vm.scheduleAutoRetry).toHaveBeenCalledOnce();
    });

    it.each([
        ['telegram', 5, true, false],
        ['telegram', 5.1, true, true],
        ['s3', 6, true, true],
        ['discord', 6, true, true],
        ['external', 7, true, false],
        ['discord', 9, false, false],
        ['discord', 9.1, false, true],
        ['huggingface', 20, false, true],
        ['s3', 20, false, false],
    ])('routes %s uploads of %s MiB with platform limits=%s', (channel, size, limited, chunked) => {
        const uploadLimits = limited ? { singleFileSize: 5 * 1024 ** 2 } : undefined;
        const vm = {
            fileList: [{ uid: 'a', uploadChannel: channel }], activeUploads: 0, maxConcurrentUploads: 1,
            $store: { getters: { userConfig: { uploadLimits } } },
            uploadFileInChunks: vi.fn(), uploadSingleFile: vi.fn(),
        };
        UploadForm.methods.uploadFile.call(vm, { file: { uid: 'a', size: size * 1024 ** 2 } });
        expect(vm.uploadFileInChunks).toHaveBeenCalledTimes(chunked ? 1 : 0);
        expect(vm.uploadSingleFile).toHaveBeenCalledTimes(chunked ? 0 : 1);
    });

    it.each(['telegram', 'discord', 's3', 'huggingface', 'webdav'])('checks the site file limit before splitting %s uploads', channel => {
        const file = { uid: '1', name: 'sample.bin', size: 6_000_000 };
        const item = { uid: file.uid, uploadChannel: channel };
        const vm = {
            fileList: [item], activeUploads: 0, maxConcurrentUploads: 2,
            $store: { getters: { userConfig: { uploadLimits: { maxFileSize: 6_000_000, chunked: false } } } },
            $t: i18n.global.t.bind(i18n.global), truncateFilename: name => name, $message: { error: vi.fn() },
            uploadFileInChunks: vi.fn(), uploadSingleFile: vi.fn(), onUploadComplete: vi.fn(),
        };
        UploadForm.methods.uploadFile.call(vm, { file });
        UploadForm.methods.uploadFile.call(vm, { file: { ...file, size: file.size + 1 } });
        expect(vm.uploadSingleFile).toHaveBeenCalledOnce();
        expect(vm.uploadFileInChunks).not.toHaveBeenCalled();
        expect(vm.onUploadComplete).toHaveBeenCalledOnce();
        expect(item).toMatchObject({ status: 'exception', skipAutoRetry: true });
        expect(vm.$message.error).toHaveBeenCalledWith(expect.stringContaining('6 MB'));
    });

    it('uses the platform chunk size for initialization and the actual file slices', async () => {
        const chunkSize = 5 * 1024 ** 2;
        const file = Object.assign(new File([new Uint8Array(chunkSize + 1)], 'photo.jpg'), { uid: 'a' });
        const vm = {
            fileList: [{ uid: 'a', uploadChannel: 's3' }], abortControllers: new Map(),
            $store: { getters: { userConfig: { uploadLimits: { chunkSize } } } },
            getFileUploadFolder: () => '', onUploadComplete: vi.fn(), $t: key => key,
            truncateFilename: name => name, exceptionList: [],
            cleanupUploadResources: vi.fn().mockResolvedValue(),
        };
        axios.mockResolvedValueOnce({ data: { success: true, uploadId: 'test' } })
            .mockResolvedValue({ data: { success: true } });
        await UploadForm.methods.uploadFileInChunks.call(vm, {
            file, onError: vi.fn(), onProgress: vi.fn(), onSuccess: vi.fn(),
        });
        expect(axios.mock.calls[3][0].url).toContain('merge=true');
        const calls = axios.mock.calls.map(([config]) => config.data);
        expect(calls[0].get('totalChunks')).toBe('2');
        expect(calls.slice(1, 3).map(form => form.get('file').size)).toEqual([chunkSize, 1]);
    });

    it('preserves the format error from a rejected chunk and does not retry or merge it', async () => {
        vi.spyOn(console, 'log').mockImplementation(() => {});
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const error = blockedError();
        axios.mockResolvedValueOnce({ data: { success: true, uploadId: 'session' } }).mockRejectedValueOnce(error);
        const file = Object.assign(new File(['test'], 'file.exe'), { uid: '1' });
        const request = { file, onError: vi.fn(), onProgress: vi.fn(), onSuccess: vi.fn() };
        const vm = {
            fileList: [{ uid: '1', uploadChannel: 'cfr2' }], abortControllers: new Map(),
            getFileUploadFolder: () => '', uploadNameType: 'default', exceptionList: [],
            cleanupUploadResources: vi.fn().mockResolvedValue(), onUploadComplete: vi.fn(),
            $t: key => key,
        };
        await UploadForm.methods.uploadFileInChunks.call(vm, request);
        expect(axios).toHaveBeenCalledTimes(2);
        expect(request.onError).toHaveBeenCalledWith(error, file);
        expect(request.onSuccess).not.toHaveBeenCalled();
        expect(vm.cleanupUploadResources).toHaveBeenCalledWith('session', 1);
        expect(vm.onUploadComplete).toHaveBeenCalledOnce();
        expect(vm.abortControllers.size).toBe(0);
    });
});
