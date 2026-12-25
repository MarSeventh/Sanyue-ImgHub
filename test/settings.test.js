import { describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import SysCogPage from '@/components/config/SysCogPage.vue';
import SysCogStatus from '@/components/config/SysCogStatus.vue';
import { buildSearchIndex } from '@/components/config/settingsSearch';
import fetchWithAuth from '@/utils/fetchWithAuth';
import unsavedSettings, { settingsSnapshot } from '@/mixins/unsavedSettings';
import { mountTemplate } from './helpers/renderTemplate';

vi.mock('@/utils/fetchWithAuth', () => ({ default: vi.fn() }));
vi.mock('@/utils/axios', () => ({ default: { get: async () => ({ data: {} }) } }));

describe('file statistics', () => {
    it.each(['kv', 'd1'])('offers a rebuild in search and after restore only when needed (%s)', async databaseType => {
        const supportsIndexRebuild = SysCogStatus.computed.supportsIndexRebuild.call({ indexInfo: { databaseType } });
        const entries = buildSearchIndex({ locale: 'en', t: key => key }, supportsIndexRebuild);
        expect(entries.some(entry => entry.id === 'sysStatus.rebuildIndex')).toBe(databaseType === 'kv');

        fetchWithAuth.mockReset().mockResolvedValueOnce(Response.json({ success: true, restoredCount: 1, failedCount: 0 }));
        const vm = {
            supportsIndexRebuild, handleProgress: vi.fn(), fetchIndexInfo: vi.fn(), rebuildIndex: vi.fn(),
            $message: { success: vi.fn() }, $t: key => key,
        };
        await SysCogStatus.methods.restoreData.call(vm, {
            text: async () => JSON.stringify({ data: { files: { 'one.png': { metadata: { TimeStamp: 1 } } } } }),
        });
        expect(vm.rebuildIndex).toHaveBeenCalledTimes(databaseType === 'kv' ? 1 : 0);
        expect(vm.fetchIndexInfo).toHaveBeenCalledTimes(databaseType === 'kv' ? 0 : 1);
    });
});

describe('unsaved settings', () => {
    it('ignores object key order while retaining meaningful nested and array changes', () => {
        expect(settingsSnapshot({ b: 2, a: { y: 1, x: 2 } })).toBe(settingsSnapshot({ a: { x: 2, y: 1 }, b: 2 }));
        expect(settingsSnapshot({ channels: ['a', 'b'] })).not.toBe(settingsSnapshot({ channels: ['b', 'a'] }));
        expect(settingsSnapshot({ nested: { enabled: false } })).not.toBe(settingsSnapshot({ nested: { enabled: true } }));
    });

    it('tracks edits, reverts and successful saves using the actual mixin', () => {
        const context = { ...unsavedSettings.data(), editableSettings: { nested: { enabled: true } } };
        const changed = () => unsavedSettings.computed.hasUnsavedChanges.call(context);
        expect(changed()).toBe(false);
        unsavedSettings.methods.markSettingsSaved.call(context);
        context.editableSettings.nested.enabled = false;
        expect(changed()).toBe(true);
        context.editableSettings.nested.enabled = true;
        expect(changed()).toBe(false);
        context.editableSettings.nested.enabled = false;
        unsavedSettings.methods.markSettingsSaved.call(context);
        expect(changed()).toBe(false);
    });
});

describe('page settings', () => {
    it('shows the CDN provider only while the switch is on, checks availability asynchronously and keeps its value when hidden', async () => {
        fetchWithAuth.mockReset();
        let resolveStatus;
        const statusPromise = new Promise(resolve => { resolveStatus = resolve; });
        fetchWithAuth.mockImplementation((url) => {
            if (url === '/api/manage/sysConfig/page?assetCdnStatus=1') return statusPromise;
            return Promise.resolve({
                ok: true,
                json: async () => ({ config: [
                    { id: 'assetCdn', type: 'boolean', label: 'Frontend asset CDN', value: false, fixed: false },
                    { id: 'assetCdnProvider', type: 'select', label: 'CDN provider', value: 'jsdelivr' },
                ] }),
            });
        });
        const page = mountTemplate(SysCogPage, 'src/components/config/SysCogPage.vue');
        try {
            // Page settings must render immediately without waiting for the async CDN status check.
            await vi.waitFor(() => expect(page.vm.loading).toBe(false));
            expect(page.text()).toContain('Frontend asset CDN');
            expect(page.text()).not.toContain('CDN provider');
            const [toggle, provider] = page.vm.settings.config;
            expect(toggle.fixed).toBe(true);
            resolveStatus({ ok: true, json: async () => ({ available: true, active: false }) });
            await vi.waitFor(() => expect(toggle.fixed).toBe(false));
            toggle.value = true;
            await nextTick();
            expect(page.text()).toContain('CDN provider');
            provider.value = 'zstatic';
            toggle.value = false;
            await nextTick();
            expect(page.find('[data-stub="el-select"]')).toBeNull();
            expect(page.text()).not.toContain('CDN provider');
            expect(page.vm.editableSettings.config).toContainEqual({ id: 'assetCdnProvider', value: 'zstatic' });
            toggle.value = true;
            await nextTick();
            expect(page.find('[data-stub="el-select"]').getAttribute('modelvalue')).toBe('zstatic');
            // Only the initial GET and async CDN status check, no POST save on toggle.
            expect(fetchWithAuth).toHaveBeenCalledTimes(2);
        } finally {
            page.unmount();
        }
    });
});
