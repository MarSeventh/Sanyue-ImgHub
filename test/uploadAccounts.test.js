import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp, h, nextTick } from 'vue';
import Login from '@/views/Login.vue';
import BaseLogin from '@/components/BaseLogin.vue';
import SysCogSecurity from '@/components/config/SysCogSecurity.vue';
import UploadAccounts from '@/components/config/UploadAccounts.vue';
import axios from '@/utils/axios';
import fetchWithAuth from '@/utils/fetchWithAuth';
import { mountTemplate } from './helpers/renderTemplate';

vi.mock('@/utils/axios', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
vi.mock('@/utils/fetchWithAuth', () => ({ default: vi.fn() }));
vi.mock('@/mixins/backgroundManager', () => ({ default: { methods: { initializeBackground() {} } } }));

let mounted;
afterEach(() => {
    mounted?.unmount();
    mounted = null;
    vi.useRealTimers();
    vi.resetAllMocks();
});

describe('upload login', () => {
    async function loadLogin() {
        const commit = vi.fn(), push = vi.fn();
        mounted = mountTemplate(Login, 'src/views/Login.vue', {
            globals: {
                $store: { getters: { userConfig: {} }, commit },
                $router: { push },
                $message: { success: vi.fn(), error: vi.fn() },
            },
        });
        const vm = mounted.vm;
        await vi.waitFor(() => expect(vm.checkingMethods).toBe(false));
        expect(axios.get).toHaveBeenCalledExactlyOnceWith('/api/auth/sessionCheck', { withCredentials: true });
        return { vm, commit, push };
    }

    it('retries the method check without sending a password after an outage', async () => {
        axios.get.mockRejectedValueOnce(new TypeError('offline'))
            .mockResolvedValueOnce({ data: { userRequired: true, accountLoginEnabled: true } });
        const { vm } = await loadLogin();
        expect(mounted.find('[role="alert"]')).toBeTruthy();
        expect(vm.loginFields).toEqual([]);
        await vm.handleLogin({});
        expect(axios.post).not.toHaveBeenCalled();
        expect(vm.loginFields.map(field => field.key)).toEqual(['username', 'password']);
    });

    it('clears credentials when switching methods and keeps them when translating field labels', async () => {
        mounted = mountTemplate(BaseLogin, 'src/components/BaseLogin.vue', {
            props: { title: 'Login', backgroundKey: 'loginBkImg', fields: [{ key: 'username' }, { key: 'password' }] },
        });
        const draft = { username: 'demo', password: 'sample-password' };
        mounted.vm.formData = { ...draft };
        mounted.props.fields = [{ key: 'username', label: '用户名' }, { key: 'password', label: '密码' }];
        await nextTick();
        expect(mounted.vm.formData).toEqual(draft);
        mounted.props.fields = [{ key: 'password' }];
        await nextTick();
        expect(mounted.vm.formData).toEqual({ password: '' });
    });

    it.each([
        ['legacy code', {}, 'code', false],
        ['account only', { accountLoginEnabled: true, authCodeEnabled: false }, 'account', false],
        ['optional shared code', { accountLoginEnabled: true, authCodeEnabled: true }, 'code', true],
    ])('offers the advertised methods and submits only the selected credentials (%s)', async (_, methods, mode, canSwitch) => {
        axios.get.mockResolvedValueOnce({ data: { valid: false, userRequired: true, ...methods } });
        axios.post.mockResolvedValueOnce({ data: 'Login success' });
        const { vm, commit, push } = await loadLogin();
        expect(mounted.findAll('[data-stub="el-radio-button"]')).toHaveLength(canSwitch ? 2 : 0);
        if (methods.accountLoginEnabled) {
            expect(vm.loginFields.map(field => field.key)).toEqual(['username', 'password']);
            await vm.handleLogin({ username: '   ', password: 'example pass' });
            expect(axios.post).not.toHaveBeenCalled();
        }
        if (canSwitch) vm.loginMode = 'code';
        if (mode === 'code') expect(vm.loginFields.map(field => field.key)).toEqual(['password']);
        vi.useFakeTimers();
        const pending = vm.handleLogin({ username: ' demo ', password: 'example pass' });
        await vi.runAllTimersAsync();
        await pending;
        expect(axios.post).toHaveBeenCalledExactlyOnceWith('/api/auth/login', mode === 'account'
            ? { username: 'demo', password: 'example pass' } : { authCode: 'example pass' });
        expect(commit).toHaveBeenCalledExactlyOnceWith('setUserLoggedIn', true);
        expect(push).toHaveBeenCalledExactlyOnceWith('/');
    });
});

describe('upload accounts in security settings', () => {
    const existing = { username: 'Demo', enabled: true };
    const form = { methods: { validate: done => done(true), clearValidate() {} }, render: () => null };

    async function loadSettings(user) {
        fetchWithAuth.mockResolvedValueOnce(Response.json({
            auth: { user: { authCode: '', ...user }, admin: { adminPassword: '', _hasPassword: true } },
            access: { userSessionMaxAge: 14, adminSessionMaxAge: 14 },
        }));
        mounted = createApp({
            ...SysCogSecurity,
            methods: { ...SysCogSecurity.methods, loadApiTokens: vi.fn() },
            render: () => ['userPassForm', 'adminPassForm', 'accessForm', 'imageTransformForm'].map(ref => h(form, { ref })),
        });
        Object.assign(mounted.config.globalProperties, {
            $t: key => key, $message: { success: vi.fn(), error: vi.fn() },
        });
        const vm = mounted.mount(document.createElement('div'));
        await vi.waitFor(() => expect(vm.loading).toBe(false));
        expect(vm.loadError).toBe('');
        fetchWithAuth.mockReset().mockImplementation(async () => Response.json({}));
        return vm;
    }

    it.each([{}, { accountsEnabled: true }, { accounts: [existing] }])('omits account fields without complete backend support (%o)', async userSettings => {
        const vm = await loadSettings(userSettings);
        expect(vm.uploadAccountsSupported).toBe(false);
        await vm.saveSettings();
        const user = JSON.parse(fetchWithAuth.mock.calls[0][1].body).auth.user;
        expect(user).not.toHaveProperty('accountsEnabled');
        expect(user).not.toHaveProperty('accounts');
    });

    it('prevents removing administrator protection while upload accounts are configured', async () => {
        const vm = await loadSettings({ accountsEnabled: false, accounts: [existing] });
        vm.clearAdminPassword = true;
        await vm.saveSettings();
        expect(vm.$message.error).toHaveBeenCalledWith('sysSecurity.accountAdminRequired');
        expect(fetchWithAuth).not.toHaveBeenCalled();
    });

    it('validates before adding, keeps the account name on password reset and confirms removal', async () => {
        const confirm = vi.fn().mockRejectedValueOnce('cancel').mockResolvedValueOnce('confirm');
        mounted = mountTemplate(UploadAccounts, 'src/components/config/UploadAccounts.vue', {
            props: {
                enabled: true, hasAdminPassword: true, accounts: [existing],
                'onUpdate:accounts': accounts => { mounted.props.accounts = accounts; },
            },
            globals: { $confirm: confirm },
        });
        const vm = mounted.vm;
        mounted.find('.add-account').click();
        for (const [username, password, confirmation, error] of [
            ['demo', 'sample-password', 'sample-password', 'duplicateAccount'],
            ['test/admin', 'sample-password', 'sample-password', 'accountNameRule'],
            ['小林', 'short', 'short', 'accountPasswordRule'],
            ['小林', 'sample-password', 'other-password', 'passwordMismatch'],
        ]) {
            vm.draft = { username, password, confirm: confirmation };
            vm.saveAccount();
            await nextTick();
            expect(mounted.find('[role="alert"]').textContent).toBe('sysSecurity.' + error);
            expect(vm.accounts).toEqual([existing]);
        }
        vm.draft.confirm = vm.draft.password;
        vm.saveAccount();
        await nextTick();
        expect(vm.accounts[1]).toEqual({ username: '小林', password: 'sample-password', enabled: true });
        vm.openEditor(0);
        vm.draft.password = 'updated-password';
        vm.draft.confirm = 'updated-password';
        vm.saveAccount();
        await nextTick();
        expect(vm.accounts[0]).toEqual({ ...existing, password: 'updated-password' });
        await vm.removeAccount(0);
        expect(vm.accounts).toHaveLength(2);
        await vm.removeAccount(0);
        await nextTick();
        expect(vm.accounts.map(row => row.username)).toEqual(['小林']);
    });

    it('keeps a failed change pending and clears new passwords after a successful retry', async () => {
        const vm = await loadSettings({ accountsEnabled: true, accounts: [existing] });
        expect(vm.uploadAccountsSupported).toBe(true);
        const added = { username: '小林', enabled: true, password: 'test-password' };
        vm.authSettings.user.accounts = [{ ...existing, enabled: false }, added];
        fetchWithAuth.mockResolvedValueOnce(Response.json({}, { status: 503 }));
        await vm.saveSettings();
        expect(vm.$message.error).toHaveBeenCalledOnce();
        expect(vm.hasUnsavedChanges).toBe(true);
        expect(vm.savedSettingsSnapshot).not.toContain('test-password');
        await vm.saveSettings();
        const [path, options] = fetchWithAuth.mock.lastCall;
        expect(path).toBe('/api/manage/sysConfig/security');
        expect(options.method).toBe('POST');
        expect(JSON.parse(options.body).auth.user.accounts).toEqual([{ ...existing, enabled: false }, added]);
        expect(JSON.stringify(vm.authSettings)).not.toContain('test-password');
        expect(vm.savedSettingsSnapshot).not.toContain('test-password');
        expect(vm.hasUnsavedChanges).toBe(false);
        await vm.saveSettings();
        expect(fetchWithAuth.mock.lastCall[1].body).not.toContain('test-password');
    });
});
