import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
vi.mock('@/utils/fetchWithAuth', () => ({ default: vi.fn() }));
vi.mock('@/utils/toast', async (importOriginal) => ({
    ...(await importOriginal()),
    toast: { success: vi.fn(), error: vi.fn() },
}));
import { toast } from '@/utils/toast';
import fetchWithAuth from '@/utils/fetchWithAuth';
import FileExpirySettings from '@/components/config/FileExpirySettings.vue';
import FileCard from '@/components/dashboard/FileCard.vue';
import FileListItem from '@/components/dashboard/FileListItem.vue';
import SysCogUpload from '@/components/config/SysCogUpload.vue';
import SysCogOthers from '@/components/config/SysCogOthers.vue';
import FileDetailDialog from '@/components/dashboard/FileDetailDialog.vue';
import Dashboard from '@/views/AdminDashBoard.vue';
import UploadHome from '@/views/UploadHome.vue';
import UploadSettingsDialog from '@/components/upload/UploadSettingsDialog.vue';
import {
    EXPIRE_FOREVER, cleanupMethodKeys, describeCleanupResult, effectiveUploadExpire, expireQuery, formatExpireOption,
    getExpiresAt, getExpiryState, getUploadFileExpiry, isFileExpirySupported, isValidExpireOption, resolveUploadExpire, sortExpireOptions,
} from '@/utils/fileExpiry';
import { mountTemplate } from './helpers/renderTemplate';

const t = (key, params) => (params ? `${key}:${JSON.stringify(params)}` : key);
const DAY = 86400000;

function jsonResponse(payload, status = 200) {
    return new Response(JSON.stringify(payload), { status, headers: { 'Content-Type': 'application/json' } });
}

async function flush() {
    for (let i = 0; i < 5; i++) {
        await Promise.resolve();
        await nextTick();
    }
}

describe('file expiry', () => {
    beforeEach(() => {
        fetchWithAuth.mockReset();
        toast.success.mockReset();
        toast.error.mockReset();
    });

    describe('options', () => {
        it('accepts the same option format as the backend', () => {
            for (const valid of ['1h', '12h', '3d', '3650d', EXPIRE_FOREVER]) expect(isValidExpireOption(valid)).toBe(true);
            for (const invalid of ['0d', '3651d', '1.5d', '1w', '01h', '', null]) expect(isValidExpireOption(invalid)).toBe(false);
        });

        it('sorts by duration, drops invalid entries and duplicates, and keeps forever last', () => {
            expect(sortExpireOptions(['forever', '7d', '12h', '7d', 'bad', '1d'])).toEqual(['12h', '1d', '7d', 'forever']);
        });

        it('formats options for display', () => {
            expect(formatExpireOption('12h', t)).toBe('fileExpiry.hours:{"n":12}');
            expect(formatExpireOption('7d', t)).toBe('fileExpiry.days:{"n":7}');
            expect(formatExpireOption(EXPIRE_FOREVER, t)).toBe('fileExpiry.forever');
        });
    });

    describe('backend support', () => {
        it('tells a disabled feature apart from a backend that predates it', () => {
            expect(isFileExpirySupported({ fileExpiry: { enabled: false } })).toBe(true);
            expect(isFileExpirySupported({ fileExpiry: { enabled: true, options: ['7d'] } })).toBe(true);
            // The platform flag exists on released backends without file expiry
            for (const config of [{}, null, undefined, { serverRuntime: 'worker' }, { fileExpiry: null }]) {
                expect(isFileExpirySupported(config)).toBe(false);
            }
        });

        it('offers upload choices only while the feature is enabled', () => {
            const enabled = { enabled: true, allowCustom: true, defaultExpire: '7d', options: ['7d'] };
            expect(getUploadFileExpiry({ fileExpiry: enabled })).toBe(enabled);
            expect(getUploadFileExpiry({ fileExpiry: { enabled: false } })).toBe(undefined);
            expect(getUploadFileExpiry({})).toBe(undefined);
            expect(UploadHome.computed.fileExpiry.call({ userConfig: { fileExpiry: { enabled: false } } })).toBe(undefined);
        });
    });

    describe('uploads', () => {
        const custom = { allowCustom: true, defaultExpire: '7d', options: ['12h', '7d', 'forever'] };

        it('sends a choice only when uploaders may choose, falling back to the default for stale choices', () => {
            expect(resolveUploadExpire(undefined, '12h')).toBe('');
            expect(resolveUploadExpire({ ...custom, allowCustom: false, options: ['7d'] }, '12h')).toBe('');
            expect(resolveUploadExpire(custom, '12h')).toBe('12h');
            expect(resolveUploadExpire(custom, '30d')).toBe('7d');
            expect(resolveUploadExpire(custom, '')).toBe('7d');
        });

        it('describes the expiry that will actually apply', () => {
            expect(effectiveUploadExpire(undefined, '')).toBe(EXPIRE_FOREVER);
            expect(effectiveUploadExpire({ ...custom, allowCustom: false }, '')).toBe('7d');
            expect(effectiveUploadExpire(custom, '12h')).toBe('12h');
        });

        it('builds the expire query parameter only when there is a value', () => {
            expect(expireQuery('12h')).toBe('&expire=12h');
            expect(expireQuery('7d', '?')).toBe('?expire=7d');
            expect(expireQuery('')).toBe('');
        });
    });

    describe('settings page', () => {
        function context(fileExpiry) {
            return { settings: { fileExpiry }, $t: t, $message: { error: vi.fn() } };
        }

        it('sorts edited options and keeps the default within them', () => {
            const vm = context({ defaultExpire: '7d', options: ['7d', 'forever'] });
            FileExpirySettings.methods.handleExpireOptionsChange.call(vm, ['forever', '3d', '12h']);
            expect(vm.settings.fileExpiry).toEqual({ defaultExpire: '12h', options: ['12h', '3d', 'forever'] });
        });

        it('rejects invalid, empty or oversized option lists without changing settings', () => {
            const vm = context({ defaultExpire: '7d', options: ['7d'] });
            for (const values of [['7d', '2w'], [], Array.from({ length: 21 }, (_, i) => `${i + 1}h`)]) {
                FileExpirySettings.methods.handleExpireOptionsChange.call(vm, values);
            }
            expect(vm.$message.error).toHaveBeenCalledTimes(3);
            expect(vm.settings.fileExpiry).toEqual({ defaultExpire: '7d', options: ['7d'] });
        });
    });

    describe('expiry indicators', () => {
        it('distinguishes permanent, valid, due within 24 hours and expired files', () => {
            const now = Date.now();
            expect(getExpiryState(null, now)).toBe(null);
            expect(getExpiryState(now + DAY + 1, now)).toBe('valid');
            expect(getExpiryState(now + DAY, now)).toBe('soon');
            expect(getExpiryState(now + 1, now)).toBe('soon');
            expect(getExpiryState(now, now)).toBe('expired');
        });

        for (const [component, name, selector] of [[FileCard, 'FileCard', '.expiry-tag'], [FileListItem, 'FileListItem', '.list-expiry-icon']]) {
            it(`updates ${name} while the page stays open and hides permanent-file indicators`, async () => {
                vi.useFakeTimers();
                const now = Date.now();
                const item = { name: 'photo.png', metadata: { ExpiresAt: now + DAY + 1000 } };
                const view = mountTemplate(component, `src/components/dashboard/${name}.vue`, { props: { item, fileLink: '/file/photo.png' }, t });
                try {
                    expect(view.find(selector).classList.contains('expiry-valid')).toBe(true);
                    await vi.advanceTimersByTimeAsync(1000);
                    expect(view.find(selector).classList.contains('expiry-soon')).toBe(true);
                    expect(view.find(selector).getAttribute('title')).toContain('fileExpiry.expiresSoon');
                    view.props.item = { ...item, metadata: { ExpiresAt: Date.now() + 1000 } };
                    await vi.advanceTimersByTimeAsync(1000);
                    expect(view.find(selector).classList.contains('expiry-expired')).toBe(true);
                    expect(view.find(selector).getAttribute('title')).toContain('fileExpiry.expiredWaiting');
                    view.props.item = { ...item, metadata: {} };
                    await nextTick();
                    expect(view.find(selector)).toBeNull();
                } finally {
                    view.unmount();
                    vi.useRealTimers();
                }
            });
        }
    });

    describe('file management', () => {
        it('reads the expiry from metadata', () => {
            expect(getExpiresAt({ ExpiresAt: 1792944000000 })).toBe(1792944000000);
            expect(getExpiresAt({})).toBe(null);
            expect(getExpiresAt(undefined)).toBe(null);
        });

        function detailContext() {
            const vm = {
                file: { name: 'album/photo.png', metadata: { ExpiresAt: Date.now() + 1000 } },
                expiryEditing: true, metadataSavingIds: {}, expiryRequestId: 0, $t: t, $emit: vi.fn(),
            };
            vm.saveExpiry = FileDetailDialog.methods.saveExpiry.bind(vm);
            return vm;
        }

        it('saves a new expiry or clears it through the metadata API', async () => {
            const later = Date.now() + 86400000;
            fetchWithAuth.mockResolvedValue(new Response(JSON.stringify({ success: true, metadata: { FileName: 'photo.png' } })));
            const vm = detailContext();

            await vm.saveExpiry(String(later));
            await vm.saveExpiry(null);

            expect(fetchWithAuth.mock.calls.map(([url, options]) => [url, options.method, JSON.parse(options.body)])).toEqual([
                ['/api/manage/metadata/album/photo.png', 'PATCH', { ExpiresAt: later }],
                ['/api/manage/metadata/album/photo.png', 'PATCH', { ExpiresAt: null }],
            ]);
            expect(vm.$emit).toHaveBeenCalledWith('metadataUpdated', 'album/photo.png', { FileName: 'photo.png' });
            expect(vm.expiryEditing).toBe(false);
        });

        it('rejects past times without a request', async () => {
            const vm = detailContext();
            await vm.saveExpiry(String(Date.now() - 1000));
            expect(fetchWithAuth).not.toHaveBeenCalled();
            expect(toast.error).toHaveBeenCalledWith('fileExpiry.mustBeFuture');
        });

        it('drops a cleared expiry from cached list and detail records', () => {
            const record = () => ({ name: 'photo.png', metadata: { FileName: 'photo.png', ExpiresAt: 1 } });
            const vm = { tableData: [record()], detailFile: record() };
            Dashboard.methods.handleMetadataUpdated.call(vm, 'photo.png', { FileName: 'renamed.png' });
            expect(vm.tableData[0].metadata).toEqual({ FileName: 'renamed.png' });
            expect(vm.detailFile.metadata).toEqual({ FileName: 'renamed.png' });

            Dashboard.methods.handleMetadataUpdated.call(vm, 'photo.png', { FileName: 'renamed.png', ExpiresAt: 2 });
            expect(vm.tableData[0].metadata.ExpiresAt).toBe(2);
        });
    });

    describe('rendered detail dialog', () => {
        let mounted;
        afterEach(() => mounted?.unmount());

        function mountDialog(file, userConfig = { fileExpiry: { enabled: false } }) {
            const events = [];
            mounted = mountTemplate(FileDetailDialog, 'src/components/dashboard/FileDetailDialog.vue', {
                props: { modelValue: true, file, onMetadataUpdated: (...args) => events.push(args) },
                globals: { $store: { getters: { userConfig } } },
                t,
            });
            return { ...mounted, events };
        }

        const file = (name, metadata = {}) => ({ name, metadata: { FileName: name, Channel: 'CloudflareR2', ...metadata } });
        const label = 'fileExpiry.expiresAt';

        it('hides the expiry row and its edit button for backends without file expiry', () => {
            for (const userConfig of [{}, { serverRuntime: 'pages' }, null]) {
                const view = mountDialog(file('a.png'), userConfig);
                expect(view.findAll(`[label="${label}"]`)).toHaveLength(0);
                expect(view.find('.expiry-change')).toBe(null);
                view.unmount();
            }
            mounted = null;
        });

        it('lets administrators edit the expiry while the feature is supported, even when it is turned off', () => {
            const view = mountDialog(file('a.png'));
            expect(view.findAll(`[label="${label}"]`)).toHaveLength(1);
            expect(view.find('.expiry-change')).not.toBe(null);
            expect(view.find('.expiry-forever')).toBe(null);
        });

        it('shows expired files as awaiting cleanup without edit actions', () => {
            const view = mountDialog(file('a.png', { ExpiresAt: Date.now() - 1000 }));
            expect(view.find('.expiry-expired').textContent).toContain('fileExpiry.expiredWaiting');
            expect(view.find('.expiry-change')).toBe(null);
            expect(view.find('.expiry-forever')).toBe(null);
        });

        it('drops the draft and edit state when another file is shown or the dialog closes', async () => {
            const view = mountDialog(file('a.png', { ExpiresAt: Date.now() + DAY }));
            view.find('.expiry-change').click();
            await nextTick();
            expect(view.vm.expiryEditing).toBe(true);
            expect(view.vm.expiryDraft).toBeGreaterThan(Date.now());
            expect(view.find('[data-stub="el-date-picker"]')).not.toBe(null);

            view.props.file = file('b.png');
            await nextTick();
            expect(view.vm.expiryEditing).toBe(false);
            expect(view.vm.expiryDraft).toBe(null);
            expect(view.find('[data-stub="el-date-picker"]')).toBe(null);

            view.find('.expiry-change').click();
            await nextTick();
            view.props.modelValue = false;
            await nextTick();
            expect(view.vm.expiryEditing).toBe(false);
        });

        it('keeps a save that returns after switching files on its own file without touching the current one', async () => {
            let resolve;
            fetchWithAuth.mockReturnValue(new Promise(r => { resolve = r; }));
            const view = mountDialog(file('a.png'));
            const later = Date.now() + DAY;
            const saving = view.vm.saveExpiry(later);
            expect(view.vm.metadataSaving).toBe(true);

            view.props.file = file('b.png');
            await nextTick();
            // The lock belongs to a.png, so b.png can still be edited
            expect(view.vm.metadataSaving).toBe(false);
            view.find('.expiry-change').click();
            await nextTick();

            resolve(jsonResponse({ success: true, metadata: { FileName: 'a.png', ExpiresAt: later } }));
            await saving;
            await flush();

            expect(fetchWithAuth.mock.calls[0][0]).toBe('/api/manage/metadata/a.png');
            expect(view.events).toEqual([['a.png', { FileName: 'a.png', ExpiresAt: later }]]);
            // b.png keeps its own edit state; the toast names the file that was saved
            expect(view.vm.expiryEditing).toBe(true);
            expect(view.vm.metadataSaving).toBe(false);
            expect(toast.success).toHaveBeenCalledWith('a.png: fileExpiry.updated');
        });

        it('saves one change at a time and disables the picker meanwhile', async () => {
            let resolve;
            fetchWithAuth.mockReturnValue(new Promise(r => { resolve = r; }));
            const view = mountDialog(file('a.png', { ExpiresAt: Date.now() + DAY }));
            view.find('.expiry-change').click();
            await nextTick();
            const first = view.vm.saveExpiry(Date.now() + 2 * DAY);
            await nextTick();
            expect(view.find('[data-stub="el-date-picker"]').getAttribute('disabled')).not.toBe(null);

            await view.vm.saveExpiry(Date.now() + 3 * DAY);
            expect(fetchWithAuth).toHaveBeenCalledTimes(1);

            resolve(jsonResponse({ success: true, metadata: { FileName: 'a.png' } }));
            await first;
            expect(view.vm.metadataSaving).toBe(false);
            expect(toast.success).toHaveBeenCalledWith('fileExpiry.updated');
        });

        it('keeps the save lock of a file through cancel and switching away and back', async () => {
            let resolve;
            fetchWithAuth.mockReturnValue(new Promise(r => { resolve = r; }));
            const view = mountDialog(file('a.png', { ExpiresAt: Date.now() + DAY }));
            view.find('.expiry-change').click();
            await nextTick();
            const first = view.vm.saveExpiry(Date.now() + 2 * DAY);

            // Cancel while saving, then try again
            view.find('.expiry-cancel').click();
            await nextTick();
            expect(view.vm.metadataSaving).toBe(true);
            await view.vm.saveExpiry(Date.now() + 3 * DAY);

            // Switch to another file and back, then try again
            view.props.file = file('b.png');
            await nextTick();
            view.props.file = file('a.png', { ExpiresAt: Date.now() + DAY });
            await nextTick();
            expect(view.vm.metadataSaving).toBe(true);
            expect(view.find('.expiry-change').getAttribute('disabled')).not.toBe(null);
            await view.vm.saveExpiry(Date.now() + 4 * DAY);
            expect(fetchWithAuth).toHaveBeenCalledTimes(1);

            resolve(jsonResponse({ success: true, metadata: { FileName: 'a.png' } }));
            await first;
            expect(view.vm.metadataSaving).toBe(false);
        });

        it('does not let a name or type save overlap an expiry save of the same file', async () => {
            let resolve;
            fetchWithAuth.mockReturnValue(new Promise(r => { resolve = r; }));
            const view = mountDialog(file('a.png', { ExpiresAt: Date.now() + DAY }));
            const expirySave = view.vm.saveExpiry(Date.now() + 2 * DAY);
            view.vm.editForm = { FileName: 'renamed.png', FileType: 'image/png' };
            await view.vm.saveMetadata();
            expect(fetchWithAuth).toHaveBeenCalledTimes(1);

            resolve(jsonResponse({ success: true, metadata: { FileName: 'a.png' } }));
            await expirySave;
            fetchWithAuth.mockResolvedValue(jsonResponse({ success: true, metadata: { FileName: 'renamed.png' } }));
            await view.vm.saveMetadata();
            expect(fetchWithAuth).toHaveBeenCalledTimes(2);
            expect(view.vm.metadataSaving).toBe(false);
        });

        it('keeps the name and type editing state of another file when an earlier save returns', async () => {
            const pending = {};
            fetchWithAuth.mockImplementation(url => new Promise(r => { pending[url.split('/').pop()] = r; }));
            const view = mountDialog(file('a.png'));
            view.vm.startEdit();
            const saveA = view.vm.saveMetadata();
            expect(view.vm.editSaving).toBe(true);

            // Switch to B and start saving its name while A is still saving
            view.props.file = file('b.png');
            await nextTick();
            expect(view.vm.editSaving).toBe(false);
            view.vm.startEdit();
            const saveB = view.vm.saveMetadata();

            pending['a.png'](jsonResponse({ success: true, metadata: { FileName: 'a.png' } }));
            await saveA;
            expect(view.vm.isEditing).toBe(true);
            expect(view.vm.editSaving).toBe(true);
            expect(toast.success).toHaveBeenCalledWith('a.png: fileDetail.metadataSaved');
            expect(view.events).toEqual([['a.png', { FileName: 'a.png' }]]);

            pending['b.png'](jsonResponse({ success: true, metadata: { FileName: 'b.png' } }));
            await saveB;
            expect(view.vm.isEditing).toBe(false);
            expect(view.vm.editSaving).toBe(false);
        });

        it('explains a refused edit of a file that expired meanwhile', async () => {
            fetchWithAuth.mockResolvedValue(jsonResponse({ success: false, message: 'File has expired and is waiting for cleanup.' }, 409));
            const view = mountDialog(file('a.png', { ExpiresAt: Date.now() + 1000 }));
            await view.vm.saveExpiry(Date.now() + DAY);
            expect(toast.error).toHaveBeenCalledWith('fileExpiry.expiredWaiting');
            expect(view.vm.metadataSaving).toBe(false);
        });
    });

    describe('rendered settings page', () => {
        let mounted;
        afterEach(() => mounted?.unmount());

        const settings = () => ({
            telemetry: {}, randomImageAPI: {}, cloudflareApiToken: {}, webDAV: {}, publicBrowse: {},
            fileExpiry: { enabled: true, defaultExpire: '7d', allowCustom: true, options: ['7d', 'forever'] },
        });

        async function mountSettings(serverRuntime, cleanupResponse) {
            fetchWithAuth.mockImplementation(async (url, options = {}) => {
                if (url === '/api/manage/expiry') {
                    return jsonResponse(options.method === 'POST' ? cleanupResponse : { success: true, pending: 4, pendingCapped: false });
                }
                if (url.startsWith('/api/manage/sysConfig/upload')) return jsonResponse(settings());
                return jsonResponse({});
            });
            const message = { success: vi.fn(), warning: vi.fn(), error: vi.fn() };
            mounted = mountTemplate(FileExpirySettings, 'src/components/config/FileExpirySettings.vue', {
                globals: { $store: { getters: { userConfig: { serverRuntime } } }, $message: message },
                t,
            });
            await flush();
            return { ...mounted, message };
        }

        it('adds a custom default to the choices and saves it for use by uploads', async () => {
            const view = await mountSettings('node');
            const picker = view.findAll('[data-stub="el-select"]')[1];
            expect(picker.hasAttribute('filterable')).toBe(true);
            expect(picker.hasAttribute('allow-create')).toBe(true);
            expect(view.vm.expireOptionChoices).toContain('12h');
            view.vm.handleDefaultExpireChange('15d');
            expect(view.vm.settings.fileExpiry.defaultExpire).toBe('15d');
            expect(view.vm.settings.fileExpiry.options).toEqual(['7d', '15d', 'forever']);
            expect(view.vm.hasUnsavedChanges).toBe(true);
            fetchWithAuth.mockClear();
            await view.vm.saveSettings();
            const saved = JSON.parse(fetchWithAuth.mock.calls.find(([, options]) => options?.method === 'POST')[1].body).fileExpiry;
            expect(saved.defaultExpire).toBe('15d');
            expect(saved.options).toEqual(['7d', '15d', 'forever']);
            expect(resolveUploadExpire(saved, '')).toBe('15d');
            expect(effectiveUploadExpire({ ...saved, allowCustom: false }, '')).toBe('15d');
            expect(view.vm.hasUnsavedChanges).toBe(false);
        });

        it('rejects invalid custom defaults and extra options at the limit while allowing existing choices', async () => {
            const view = await mountSettings('node');
            for (const value of ['0h', '3651d', '1w', '']) view.vm.handleDefaultExpireChange(value);
            expect(view.vm.settings.fileExpiry).toEqual(settings().fileExpiry);
            expect(view.message.error).toHaveBeenCalledTimes(4);
            const options = Array.from({ length: 20 }, (_, index) => `${index + 1}h`);
            view.vm.settings.fileExpiry.options = options;
            view.vm.settings.fileExpiry.defaultExpire = '1h';
            view.vm.handleDefaultExpireChange('21h');
            expect(view.message.error).toHaveBeenLastCalledWith('fileExpiry.tooManyOptions');
            expect(view.vm.settings.fileExpiry.defaultExpire).toBe('1h');
            expect(view.vm.settings.fileExpiry.options).toEqual(options);
            view.vm.handleDefaultExpireChange('12h');
            expect(view.vm.settings.fileExpiry.defaultExpire).toBe('12h');
            expect(view.vm.settings.fileExpiry.options).toHaveLength(20);
        });

        it('saves expiry with the latest channel settings and leaves later edits dirty', async () => {
            const view = await mountSettings('node');
            expect(view.vm.hasUnsavedChanges).toBe(false);
            view.vm.settings.fileExpiry.defaultExpire = 'forever';
            const latest = { fileExpiry: settings().fileExpiry, s3: { channels: [{ name: 'new-channel', bucketName: 'photos', secretAccessKey: 'existing-secret' }] } };
            fetchWithAuth.mockClear();
            fetchWithAuth.mockResolvedValueOnce(jsonResponse(latest));
            let finishSave;
            fetchWithAuth.mockImplementationOnce(() => new Promise(resolve => { finishSave = resolve; }));
            const saving = view.vm.saveSettings();
            await flush();
            expect(fetchWithAuth.mock.calls[0][0]).toBe('/api/manage/sysConfig/upload');
            expect(JSON.parse(fetchWithAuth.mock.calls[1][1].body)).toEqual({
                ...latest, fileExpiry: { ...settings().fileExpiry, defaultExpire: 'forever' },
            });
            view.vm.settings.fileExpiry.allowCustom = false;
            finishSave(jsonResponse({}));
            await saving;
            expect(view.vm.hasUnsavedChanges).toBe(true);
            expect(view.message.success).toHaveBeenCalled();
        });

        it('preserves the expiry draft when fetching current settings or saving fails', async () => {
            const view = await mountSettings('node');
            view.vm.settings.fileExpiry.defaultExpire = 'forever';
            for (const failRead of [true, false]) {
                fetchWithAuth.mockReset();
                fetchWithAuth.mockResolvedValueOnce(jsonResponse(failRead ? {} : settings(), failRead ? 500 : 200));
                if (!failRead) fetchWithAuth.mockResolvedValueOnce(jsonResponse({}, 500));
                await view.vm.saveSettings();
                expect(fetchWithAuth).toHaveBeenCalledTimes(failRead ? 1 : 2);
                expect(view.vm.hasUnsavedChanges).toBe(true);
                expect(view.vm.settings.fileExpiry.defaultExpire).toBe('forever');
                expect(view.vm.saving).toBe(false);
            }
            expect(view.message.error).toHaveBeenCalledTimes(2);
        });

        it('keeps expiry out of the other settings form and its save payload', async () => {
            const { fileExpiry, ...others } = settings();
            fetchWithAuth.mockImplementation(async url => jsonResponse(url.includes('sysConfig/others') ? others : {}));
            mounted = mountTemplate(SysCogOthers, 'src/components/config/SysCogOthers.vue', {
                globals: { $message: { success: vi.fn(), error: vi.fn() } }, t,
            });
            await flush();
            expect(mounted.text()).not.toContain('fileExpiry.title');
            mounted.vm.settings.publicBrowse.enabled = true;
            await mounted.vm.saveSettings();
            const [, request] = fetchWithAuth.mock.calls.find(([, options]) => options?.method === 'POST');
            const saved = JSON.parse(request.body);
            expect(saved).not.toHaveProperty('fileExpiry');
            expect(saved.publicBrowse.enabled).toBe(true);
        });

        it('places expiry settings after the upload channels', async () => {
            const channels = Object.fromEntries(['telegram', 'cfr2', 's3', 'discord', 'huggingface', 'webdav'].map(type => [type, { channels: [], loadBalance: {} }]));
            fetchWithAuth.mockImplementation(async () => jsonResponse(channels));
            mounted = mountTemplate(SysCogUpload, 'src/components/config/SysCogUpload.vue', { t });
            await flush();
            const groups = mounted.findAll('.channel-group');
            expect(groups).toHaveLength(6);
            expect(groups.at(-1).nextElementSibling.dataset.stub).toBe('FileFormatSettings');
            expect(groups.at(-1).nextElementSibling.nextElementSibling.dataset.stub).toBe('FileExpirySettings');
        });

        function tooltipTexts(view) {
            return view.findAll('[data-stub="el-tooltip"] [data-slot="content"]').map(node => node.textContent).join('\n');
        }

        function textOutsideTooltips(view) {
            const clone = view.el.cloneNode(true);
            clone.querySelectorAll('[data-slot="content"]').forEach(node => node.remove());
            return clone.textContent;
        }

        it('keeps cleanup explanations in the question-mark tooltip and the pending count visible', async () => {
            const view = await mountSettings('worker');
            const help = tooltipTexts(view);
            for (const key of ['fileExpiry.cleanupWorker', 'fileExpiry.cleanupGrace', 'fileExpiry.pendingTooltip', 'fileExpiry.manualCleanup']) {
                expect(help).toContain(key);
                expect(textOutsideTooltips(view)).not.toContain(key);
            }
            expect(help).not.toContain('fileExpiry.cleanupPages');
            const tooltips = view.findAll('[data-stub="el-tooltip"] [data-slot="content"]');
            const cleanupHelp = tooltips.find(node => node.textContent.includes('fileExpiry.cleanupWorker'));
            const expiryHelp = tooltips.find(node => node.textContent.includes('fileExpiry.settingsTooltip'));
            expect(expiryHelp.textContent).toContain('fileExpiry.expiryAccess');
            expect(expiryHelp.textContent).toContain('fileExpiry.disableTooltip');
            expect(cleanupHelp.textContent).not.toContain('fileExpiry.expiryAccess');
            expect(cleanupHelp.textContent).not.toContain('fileExpiry.disableTooltip');
            expect(view.find('.expiry-pending').textContent).toBe('fileExpiry.pending:{"count":4}');
        });

        it('describes every platform when the runtime is unknown', async () => {
            const help = tooltipTexts(await mountSettings(undefined));
            for (const key of ['fileExpiry.cleanupWorker', 'fileExpiry.cleanupNode', 'fileExpiry.cleanupPages', 'fileExpiry.cleanupEdgeOne']) {
                expect(help).toContain(key);
            }
        });

        it('reports partial failures and remaining files after a manual cleanup', async () => {
            const view = await mountSettings('pages', {
                success: true, pending: 3, pendingCapped: false, cleanup: { deleted: 2, failed: 1, hasMore: true },
            });
            const button = view.findAll('[data-stub="el-button"]').find(node => node.textContent === 'fileExpiry.cleanNow');
            button.click();
            await flush();
            expect(view.message.warning).toHaveBeenCalledWith(
                'fileExpiry.cleaned:{"count":2}fileExpiry.separatorfileExpiry.cleanedFailed:{"count":1}fileExpiry.separatorfileExpiry.cleanedMore'
            );
            expect(view.message.success).not.toHaveBeenCalled();
            expect(view.find('.expiry-pending').textContent).toBe('fileExpiry.pending:{"count":3}');
        });
    });

    describe('cleanup feedback', () => {
        it('only reports success when nothing failed and nothing is left', () => {
            expect(describeCleanupResult({ deleted: 3, failed: 0, hasMore: false }, t))
                .toEqual({ type: 'success', message: 'fileExpiry.cleaned:{"count":3}' });
            expect(describeCleanupResult({ deleted: 0, failed: 2, hasMore: false }, t).type).toBe('warning');
            expect(describeCleanupResult({ deleted: 5, failed: 0, hasMore: true }, t))
                .toEqual({ type: 'warning', message: 'fileExpiry.cleaned:{"count":5}fileExpiry.separatorfileExpiry.cleanedMore' });
            expect(describeCleanupResult(undefined, t)).toEqual({ type: 'success', message: 'fileExpiry.cleaned:{"count":0}' });
        });

        it('picks the cleanup explanation for the deployment platform', () => {
            expect(cleanupMethodKeys('pages')).toEqual(['fileExpiry.cleanupPages']);
            expect(cleanupMethodKeys('node')).toEqual(['fileExpiry.cleanupNode']);
            expect(cleanupMethodKeys('edgeone')).toEqual(['fileExpiry.cleanupEdgeOne']);
            expect(cleanupMethodKeys('other')).toHaveLength(4);
        });
    });

    describe('rendered upload settings', () => {
        let mounted;
        afterEach(() => mounted?.unmount());

        it('shows the expiry choice only when uploaders may choose', () => {
            const render = fileExpiry => mountTemplate(UploadSettingsDialog, 'src/components/upload/UploadSettingsDialog.vue', {
                props: { modelValue: true, fileExpiry }, t,
            });
            for (const fileExpiry of [undefined, { enabled: true, allowCustom: false, defaultExpire: '7d', options: ['7d'] }]) {
                mounted = render(fileExpiry);
                expect(mounted.text()).not.toContain('fileExpiry.label');
                mounted.unmount();
            }
            mounted = render({ enabled: true, allowCustom: true, defaultExpire: '7d', options: ['12h', '7d'] });
            expect(mounted.text()).toContain('fileExpiry.label');
            const headings = mounted.findAll('.section-title').map(node => node.textContent);
            expect(headings.indexOf('fileExpiry.title')).toBe(headings.indexOf('uploadSettings.fileNaming') + 1);
        });
    });
});
