import { describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import SysCogPage from '@/components/config/SysCogPage.vue';
import SysCogStatus from '@/components/config/SysCogStatus.vue';
import DatabaseStatus from '@/components/config/DatabaseStatus.vue';
import { buildSearchIndex } from '@/components/config/settingsSearch';
import fetchWithAuth from '@/utils/fetchWithAuth';
import unsavedSettings, { settingsSnapshot } from '@/mixins/unsavedSettings';
import { mountTemplate } from './helpers/renderTemplate';

vi.mock('@/utils/fetchWithAuth', () => ({ default: vi.fn() }));
vi.mock('@/utils/axios', () => ({ default: { get: async () => ({ data: {} }) } }));

describe('file statistics', () => {
    it('refreshes only the selected trend and preserves the overview on a failed date change', async () => {
        const vm = {
            ...SysCogStatus.data(), ...SysCogStatus.methods,
            $message: { error: vi.fn() }, $t: key => key,
        };
        const range = { startDate: '2026-03-01', endDate: '2026-03-10' };
        const overview = { totalFiles: 42, lastUpdated: 1, channelStats: { S3: 42 } };
        const trend = { range, total: [4] };
        fetchWithAuth.mockReset()
            .mockResolvedValueOnce(Response.json({ ...overview, uploadTrend: { total: [42] } }))
            .mockResolvedValueOnce(Response.json({ success: true, uploadTrend: trend }))
            .mockRejectedValueOnce(new TypeError('Network error'));

        await vm.fetchIndexInfo();
        expect(fetchWithAuth.mock.calls[0][0]).not.toContain('trendOnly');
        vm.trendDateRange = [range.startDate, range.endDate];
        await vm.handleTrendDateRangeChange(vm.trendDateRange);
        const params = new URL(fetchWithAuth.mock.calls[1][0], 'https://img.test').searchParams;
        expect(params.get('trendOnly')).toBe('true');
        expect(params.get('trendStartDate')).toBe(range.startDate);
        expect(vm.indexInfo).toEqual({ ...overview, uploadTrend: trend });

        vm.trendDateRange = ['2026-04-01', '2026-04-10'];
        await vm.handleTrendDateRangeChange(vm.trendDateRange);
        expect(vm.$message.error).toHaveBeenCalledOnce();
        expect(vm.indexInfo).toEqual({ ...overview, uploadTrend: trend });
        expect(vm.trendDateRange).toEqual([range.startDate, range.endDate]);
        expect(vm.indexInfoError).toBe(false);
        expect(vm.trendRefreshing).toBe(false);
    });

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

describe('database upgrades', () => {
    function mountStatus(database) {
        const props = {
            modelValue: database,
            'onUpdate:modelValue': value => { page.props.modelValue = value; },
        };
        const page = mountTemplate(DatabaseStatus, 'src/components/config/DatabaseStatus.vue', {
            props, globals: { $message: { error: vi.fn() } },
            t: (key, params) => params?.count || key,
        });
        return page;
    }

    it('keeps migration details available when statistics fail and ignores older progress from a slow refresh', async () => {
        const vm = {
            ...SysCogStatus.data(), ...SysCogStatus.methods,
            $message: { error: vi.fn() }, $t: key => key,
        };
        const database = { type: 'D1', status: 'failed', task: 'fileQueries', error: 'migration' };
        fetchWithAuth.mockReset().mockResolvedValueOnce(Response.json({ success: false, database }, { status: 503 }));
        await vm.fetchIndexInfo();
        expect(vm.indexInfoError).toBe(true);
        expect(vm.statisticsBlocked).toBe(false);
        expect(vm.$message.error).toHaveBeenCalledOnce();
        expect(vm.indexInfo.database).toEqual(database);
        fetchWithAuth.mockResolvedValueOnce(Response.json({ success: true, totalFiles: 42, database }));
        const pending = vm.fetchIndexInfo();
        vm.indexInfo.database = { type: 'D1', status: 'running' };
        await pending;
        expect(vm.indexInfo.database.status).toBe('running');
        expect(vm.indexInfo.totalFiles).toBe(42);
    });

    it('defers maintenance actions and the duplicate scan probe until a blocking upgrade finishes', async () => {
        const database = { type: 'D1', status: 'pending', mode: 'blocking' };
        const ready = { type: 'D1', status: 'ready' };
        fetchWithAuth.mockReset()
            .mockResolvedValueOnce(Response.json({ error: 'DATABASE_UPGRADING', database }, { status: 503 }))
            .mockResolvedValueOnce(Response.json({ totalFiles: 42, database: ready }))
            .mockResolvedValueOnce(Response.json({ supported: false }));
        const page = mountTemplate(SysCogStatus, 'src/components/config/SysCogStatus.vue', {
            globals: { $store: { getters: {} } },
        });
        try {
            await vi.waitFor(() => expect(page.vm.statisticsBlocked).toBe(true));
            expect(fetchWithAuth).toHaveBeenCalledOnce();
            expect(page.find('.backup-btn').getAttribute('disabled')).toBe('true');
            await page.vm.updateDatabaseStatus(ready);
            await vi.waitFor(() => expect(page.vm.dupScanSupported).toBe(false));
            expect(page.find('.backup-btn').getAttribute('disabled')).toBe('false');
            expect(page.find('.dedup-scan-btn').getAttribute('disabled')).toBe('true');
            expect(fetchWithAuth).toHaveBeenLastCalledWith('/api/manage/dedup/scan', { method: 'GET' });
        } finally {
            page.unmount();
        }
    });

    it.each([
        { status: 'ready', version: '2.8.3' },
        { status: 'running', mode: 'background', task: 'fileQueries' },
        { status: 'failed', mode: 'background', task: 'fileQueries', error: 'quota' },
    ])('reads statistics exactly once when a blocking upgrade gives way to $status', async next => {
        const vm = {
            ...SysCogStatus.data(), ...SysCogStatus.methods,
            $message: { error: vi.fn() }, $t: key => key,
        };
        const database = { type: 'D1', status: 'pending', mode: 'blocking', task: 'prepareFiles', processed: 1000 };
        const unblocked = { type: 'D1', ...next };
        fetchWithAuth.mockReset()
            .mockResolvedValueOnce(Response.json({ success: false, error: 'DATABASE_UPGRADING', database }, { status: 503 }))
            .mockResolvedValueOnce(Response.json({ success: true, totalFiles: 42, database: unblocked }));
        await vm.fetchIndexInfo();
        expect(vm.indexInfo.database).toEqual(database);
        expect(vm.statisticsBlocked).toBe(true);
        expect(vm.indexInfoError).toBe(false);
        expect(vm.$message.error).not.toHaveBeenCalled();
        expect(SysCogStatus.computed.formattedFileCount.call(vm)).toBe('—');
        expect(SysCogStatus.computed.systemHealthState.call(vm)).toBe('checking');
        expect(SysCogStatus.computed.systemStatusSummary.call(vm)).toBe('sysStatus.database.summaryWaiting');
        vm.updateDatabaseStatus({ ...database, status: 'running' });
        expect(fetchWithAuth).toHaveBeenCalledOnce();
        await vm.updateDatabaseStatus(unblocked);
        expect(vm.indexInfo.database).toEqual(unblocked);
        await vm.updateDatabaseStatus({ type: 'D1', status: 'ready' });
        expect(fetchWithAuth).toHaveBeenCalledTimes(2);
        expect(fetchWithAuth.mock.calls[1][0]).toContain('action=info');
        expect(vm.statisticsBlocked).toBe(false);
        expect(vm.indexInfo.totalFiles).toBe(42);
    });

    it('keeps an unversioned KV database quiet and identifies failed migrations separately from missing statistics', async () => {
        vi.useFakeTimers();
        fetchWithAuth.mockReset();
        const page = mountStatus({ type: 'KV', version: null, status: 'ready' });
        try {
            expect(page.find('.database-tag').textContent.trim()).toBe('KV');
            expect(page.text()).not.toContain('sysStatus.database.version');
            const database = { type: 'KV', task: 'futureTask', status: 'failed', error: 'quota' };
            page.props.modelValue = database;
            await nextTick();
            expect(page.text()).toContain('sysStatus.database.upgrade');
            expect(page.text()).toContain('sysStatus.database.quota');
            const vm = { indexInfo: { database, totalFiles: 42 }, $t: key => key, currentLocale: 'en' };
            for (const key of ['statisticsUnavailable', 'databaseUpgradeFailed', 'systemHealthState']) {
                vm[key] = SysCogStatus.computed[key].call(vm);
            }
            expect(vm.systemHealthState).toBe('attention');
            expect(SysCogStatus.computed.systemStatusSummary.call(vm)).toBe('sysStatus.database.summaryFailed');
            expect(SysCogStatus.computed.emptyChartMessage.call(vm)).toBe('sysStatus.noData');
            expect(SysCogStatus.computed.formattedFileCount.call(vm)).toBe('42');
            await vi.advanceTimersByTimeAsync(60000);
            expect(fetchWithAuth).not.toHaveBeenCalled();
        } finally {
            page.unmount();
            vi.useRealTimers();
        }
    });

    it('polls only migration progress, respects retry time, and stops once ready', async () => {
        vi.useFakeTimers();
        const database = { type: 'D1', status: 'running', task: 'fileQueries', processed: 12000 };
        const page = mountStatus(database);
        try {
            expect(page.text()).toContain('12,000');
            expect(page.text()).toContain('sysStatus.database.fileQueries');
            fetchWithAuth.mockReset()
                .mockResolvedValueOnce(Response.json({ database: { ...database, status: 'retrying', retryAt: Date.now() + 60000 } }))
                .mockResolvedValueOnce(Response.json({ database: { type: 'D1', status: 'ready', version: '2.8.3' } }));
            await vi.advanceTimersByTimeAsync(59000);
            expect(fetchWithAuth).toHaveBeenCalledExactlyOnceWith('/api/manage/list?action=database-status', expect.objectContaining({ method: 'GET' }));
            await vi.advanceTimersByTimeAsync(61000);
            expect(fetchWithAuth).toHaveBeenCalledTimes(2);
            expect(page.text()).toContain('2.8.3');
            expect(page.find('.database-task')).toBeNull();
        } finally {
            page.unmount();
            vi.useRealTimers();
        }
    });

    it('prevents duplicate retries and cancels progress checks when leaving the page', async () => {
        vi.useFakeTimers();
        const database = { type: 'Turso', status: 'failed', task: 'fileQueries' };
        const page = mountStatus(database);
        try {
            fetchWithAuth.mockReset().mockResolvedValueOnce(Response.json({ database: { ...database, status: 'running' } }));
            page.find('.database-retry').click();
            page.find('.database-retry').click();
            await vi.advanceTimersByTimeAsync(0);
            expect(fetchWithAuth).toHaveBeenCalledExactlyOnceWith('/api/manage/list?action=database-retry', expect.objectContaining({ method: 'POST' }));
            expect(page.find('.database-retry')).toBeNull();
        } finally {
            page.unmount();
            await vi.advanceTimersByTimeAsync(60000);
            vi.useRealTimers();
        }
        expect(fetchWithAuth).toHaveBeenCalledOnce();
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
