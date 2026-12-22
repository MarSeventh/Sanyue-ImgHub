import { describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import SysCogPage from '@/components/config/SysCogPage.vue';
import fetchWithAuth from '@/utils/fetchWithAuth';
import unsavedSettings, { settingsSnapshot } from '@/mixins/unsavedSettings';
import { mountTemplate } from './helpers/renderTemplate';

vi.mock('@/utils/fetchWithAuth', () => ({ default: vi.fn() }));
vi.mock('@/utils/axios', () => ({ default: { get: async () => ({ data: {} }) } }));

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
            resolveStatus({ ok: true, json: async () => ({ available: true, active: false }) });
            await vi.waitFor(() => expect(fetchWithAuth).toHaveBeenCalledWith('/api/manage/sysConfig/page?assetCdnStatus=1'));
            const [toggle, provider] = page.vm.settings.config;
            expect(toggle.fixed).toBe(false);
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
