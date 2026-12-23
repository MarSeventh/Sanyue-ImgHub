import { nextTick, reactive } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('@/utils/fetchWithAuth', () => ({ default: vi.fn() }));
import fetchWithAuth from '@/utils/fetchWithAuth';
import {
    MCP_DEFAULT_PROTOCOL_VERSION,
    MCP_DOCS_URL,
    MCP_DOCS_URL_EN,
    MCP_ENDPOINT_PATH,
    MCP_TOKEN_ENV_VAR,
    MCP_TOKEN_PLACEHOLDER,
    buildMcpClientConfigs,
    buildMcpEndpointUrl,
    getMcpDocsUrl,
    probeMcpEndpoint,
} from '@/utils/mcpConfig';
import McpConfigGuide from '@/components/config/McpConfigGuide.vue';
import SysCogSecurity from '@/components/config/SysCogSecurity.vue';
import { mountTemplate } from './helpers/renderTemplate';

function jsonResponse(payload, status = 200) {
    return {
        ok: status >= 200 && status < 300,
        status,
        json: async () => payload,
    };
}

function invalidJsonResponse(status = 200) {
    return {
        ok: status >= 200 && status < 300,
        status,
        json: async () => {
            throw new SyntaxError('Unexpected token < in JSON');
        },
    };
}

beforeEach(() => {
    fetchWithAuth.mockReset();
});

describe('MCP endpoint URL and client config generation', () => {
    it('builds the MCP endpoint URL from an explicit or normalized origin', () => {
        expect(buildMcpEndpointUrl('https://img.example.com')).toBe('https://img.example.com/api/mcp');
        expect(buildMcpEndpointUrl('https://img.example.com/// ')).toBe('https://img.example.com/api/mcp');
        expect(buildMcpEndpointUrl('  ')).toBe(MCP_ENDPOINT_PATH);
        expect(buildMcpEndpointUrl('')).toBe(MCP_ENDPOINT_PATH);
    });

    it('resolves localized MCP documentation URLs', () => {
        expect(getMcpDocsUrl('zh-CN')).toBe(MCP_DOCS_URL);
        expect(getMcpDocsUrl('en')).toBe(MCP_DOCS_URL_EN);
        expect(getMcpDocsUrl('en-US')).toBe(MCP_DOCS_URL_EN);
        expect(getMcpDocsUrl()).toBe(MCP_DOCS_URL);
    });

    it('generates client snippets with placeholder token by default and keeps raw tokens out of Codex config.toml', () => {
        const endpoint = 'https://img.example.com/api/mcp';
        const configs = buildMcpClientConfigs(endpoint);

        expect(configs.agent.prompt).toContain(MCP_DOCS_URL);
        expect(configs.agent.prompt).toContain(endpoint);
        expect(configs.agent.prompt).toContain(`Bearer ${MCP_TOKEN_PLACEHOLDER}`);
        expect(configs.agent.prompt).toContain('bearer_token_env_var');

        expect(configs.codex.toml).toContain('[mcp_servers.imgbed]');
        expect(configs.codex.toml).toContain(`url = "${endpoint}"`);
        expect(configs.codex.toml).toContain(`bearer_token_env_var = "${MCP_TOKEN_ENV_VAR}"`);
        expect(configs.codex.toml).not.toContain(MCP_TOKEN_PLACEHOLDER);

        expect(configs.codex.cli).toContain(`export ${MCP_TOKEN_ENV_VAR}="${MCP_TOKEN_PLACEHOLDER}"`);
        expect(configs.codex.cli).toContain(`codex mcp add imgbed --url "${endpoint}" --bearer-token-env-var ${MCP_TOKEN_ENV_VAR}`);

        expect(configs.claudeCode.cli).toBe(
            `claude mcp add --transport http imgbed "${endpoint}" --header "Authorization: Bearer ${MCP_TOKEN_PLACEHOLDER}"`
        );

        const parsedGeneric = JSON.parse(configs.generic.json);
        expect(parsedGeneric).toEqual({
            mcpServers: {
                imgbed: {
                    url: endpoint,
                    headers: {
                        Authorization: `Bearer ${MCP_TOKEN_PLACEHOLDER}`,
                    },
                },
            },
        });
    });

    it('substitutes a provided token into CLI, generic, and AI prompt templates while keeping Codex config.toml env-var based', () => {
        const endpoint = 'https://img.example.com/api/mcp';
        const token = 'imgbed_live_token_123';
        const configs = buildMcpClientConfigs(endpoint, { token, docsUrl: MCP_DOCS_URL_EN });

        expect(configs.agent.prompt).toContain(MCP_DOCS_URL_EN);
        expect(configs.agent.prompt).toContain(`Bearer ${token}`);
        expect(configs.codex.toml).toContain(`bearer_token_env_var = "${MCP_TOKEN_ENV_VAR}"`);
        expect(configs.codex.toml).not.toContain(token);
        expect(configs.codex.cli).toContain(`export ${MCP_TOKEN_ENV_VAR}="${token}"`);
        expect(configs.claudeCode.cli).toContain(`--header "Authorization: Bearer ${token}"`);
        expect(JSON.parse(configs.generic.json).mcpServers.imgbed.headers.Authorization).toBe(`Bearer ${token}`);
    });

    it('falls back to the placeholder for blank tokens and escapes shell/JSON special characters', () => {
        const endpoint = 'https://img.example.com/api/mcp';
        const blankConfigs = buildMcpClientConfigs(endpoint, { token: '   ' });
        expect(blankConfigs.agent.prompt).toContain(MCP_TOKEN_PLACEHOLDER);
        expect(blankConfigs.claudeCode.cli).toContain(MCP_TOKEN_PLACEHOLDER);

        const trickyToken = 'tok"en$1\\`x';
        const ipv6Endpoint = 'http://[::1]:8080/api/mcp';
        const escapedConfigs = buildMcpClientConfigs(ipv6Endpoint, { token: trickyToken });
        expect(escapedConfigs.claudeCode.cli).toContain(`"${ipv6Endpoint}"`);
        expect(escapedConfigs.claudeCode.cli).toContain('Bearer tok\\"en\\$1\\\\\\`x"');
        expect(escapedConfigs.codex.cli).toContain('export IMGBED_API_TOKEN="tok\\"en\\$1\\\\\\`x"');
        expect(escapedConfigs.codex.cli).toContain(`--url "${ipv6Endpoint}"`);
        expect(JSON.parse(escapedConfigs.generic.json).mcpServers.imgbed.headers.Authorization).toBe(`Bearer ${trickyToken}`);
    });
});

describe('MCP connectivity probe', () => {
    it('runs initialize only and returns connection status and protocol version without tool count', async () => {
        fetchWithAuth.mockResolvedValueOnce(jsonResponse({
            jsonrpc: '2.0',
            id: 1,
            result: {
                protocolVersion: '2025-03-26',
                serverInfo: { name: 'cloudflare-imgbed', version: '2.7.9' },
            },
        }));

        const result = await probeMcpEndpoint();

        expect(fetchWithAuth).toHaveBeenCalledTimes(1);
        const [url, opts] = fetchWithAuth.mock.calls[0];
        expect(url).toBe('/api/mcp');
        expect(opts.method).toBe('POST');
        expect(JSON.parse(opts.body)).toEqual({
            jsonrpc: '2.0',
            id: 1,
            method: 'initialize',
            params: {
                protocolVersion: MCP_DEFAULT_PROTOCOL_VERSION,
                capabilities: {},
                clientInfo: { name: 'sanyue-imghub-web', version: '1.0.0' },
            },
        });

        expect(result).toEqual({
            status: 'ok',
            protocolVersion: '2025-03-26',
            serverInfo: { name: 'cloudflare-imgbed', version: '2.7.9' },
        });
        expect('toolCount' in result).toBe(false);
        expect('toolNames' in result).toBe(false);
    });

    it('reports unsupported for legacy backends returning 404, 405, HTML, or non-JSON-RPC payloads', async () => {
        for (const response of [
            jsonResponse({ error: 'Not Found' }, 404),
            jsonResponse({ error: 'Method Not Allowed' }, 405),
            invalidJsonResponse(200),
            jsonResponse({ ok: true }, 200),
            jsonResponse({ jsonrpc: '2.0', id: 1, result: null }, 200),
            jsonResponse({ jsonrpc: '2.0', id: 1, result: [] }, 200),
        ]) {
            fetchWithAuth.mockReset();
            fetchWithAuth.mockResolvedValueOnce(response);
            const result = await probeMcpEndpoint();
            expect(result.status).toBe('unsupported');
            expect(fetchWithAuth).toHaveBeenCalledTimes(1);
        }
    });

    it('reports error on HTTP 500, JSON-RPC errors, or network failure', async () => {
        fetchWithAuth.mockResolvedValueOnce(jsonResponse({ error: { message: 'Server error' } }, 500));
        expect(await probeMcpEndpoint()).toMatchObject({ status: 'error', httpStatus: 500, message: 'Server error' });

        fetchWithAuth.mockResolvedValueOnce(jsonResponse({
            jsonrpc: '2.0',
            id: 1,
            error: { code: -32600, message: 'Invalid Request' },
        }));
        expect(await probeMcpEndpoint()).toMatchObject({ status: 'error', message: 'Invalid Request' });

        fetchWithAuth.mockRejectedValueOnce(new Error('Network down'));
        expect(await probeMcpEndpoint()).toEqual({ status: 'error', message: 'Network down' });

        fetchWithAuth.mockResolvedValueOnce(jsonResponse({}, 503));
        expect(await probeMcpEndpoint()).toEqual({ status: 'error', httpStatus: 503, message: '' });
    });
});

describe('McpConfigGuide component behavior', () => {
    it('keeps Security Settings compact until the Setup Guide dialog is opened', async () => {
        const mounted = mountTemplate(McpConfigGuide, 'src/components/config/McpConfigGuide.vue', {
            props: { recentToken: { id: '', name: '', token: '' } },
            globals: {
                $message: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
                $i18n: { locale: 'zh-CN' },
            },
        });

        try {
            // Compact page shows endpoint, test button, and guide trigger; snippets & permission map are not inline
            expect(mounted.find('.mcp-endpoint-input')).not.toBeNull();
            expect(mounted.text()).toContain('sysSecurity.mcpTestBtn');
            expect(mounted.text()).toContain('sysSecurity.mcpGuideBtn');
            expect(mounted.find('.mcp-dialog-body')).toBeNull();
            expect(mounted.text()).not.toContain(MCP_TOKEN_PLACEHOLDER);
            expect(mounted.text()).not.toContain('upload_file');

            // Opening the guide dialog exposes client selector, snippets, and docs link
            mounted.vm.openGuideDialog();
            await nextTick();

            expect(mounted.find('.mcp-dialog-body')).not.toBeNull();
            expect(mounted.vm.activeClient).toBe('agent');
            expect(mounted.text()).toContain('sysSecurity.mcpAgentIntro');
            expect(mounted.text()).toContain(MCP_TOKEN_PLACEHOLDER);
            expect(mounted.text()).toContain(MCP_DOCS_URL);
            expect(mounted.find('.mcp-docs-link')?.getAttribute('href')).toBe(MCP_DOCS_URL);

            // Switch clients inside the dialog
            mounted.vm.activeClient = 'codex';
            await nextTick();
            expect(mounted.text()).toContain('codex mcp add');
            expect(mounted.text()).toContain('[mcp_servers.imgbed]');

            mounted.vm.activeClient = 'claudeCode';
            await nextTick();
            expect(mounted.text()).toContain('claude mcp add --transport http');

            mounted.vm.activeClient = 'generic';
            await nextTick();
            expect(mounted.text()).toContain('"mcpServers"');
        } finally {
            mounted.unmount();
        }
    });

    it('keeps real token opt-in, warns in AI Auto-Setup even after switching tabs, and resets on new token or deletion', async () => {
        const mounted = mountTemplate(McpConfigGuide, 'src/components/config/McpConfigGuide.vue', {
            props: { recentToken: { id: '', name: '', token: '' } },
            globals: { $message: { success: vi.fn(), error: vi.fn() } },
        });

        try {
            mounted.vm.openGuideDialog();
            await nextTick();
            expect(mounted.find('.mcp-token-toggle')).toBeNull();
            expect(mounted.find('.mcp-token-warning')).toBeNull();

            // Freshly created token exposes opt-in checkbox, defaulting to unchecked placeholder
            mounted.props.recentToken = { id: 'tok-1', name: 'codex-bot', token: 'imgbed_secret_one' };
            await nextTick();
            expect(mounted.find('.mcp-token-toggle')).not.toBeNull();
            expect(mounted.vm.useRecentToken).toBe(false);
            expect(mounted.text()).not.toContain('imgbed_secret_one');
            expect(mounted.find('.mcp-token-warning')).toBeNull();

            // Check the box while on Codex: CLI gets token, TOML stays env-var, no AI warning
            mounted.vm.activeClient = 'codex';
            mounted.vm.useRecentToken = true;
            await nextTick();
            const codeBlocks = mounted.findAll('.mcp-code-block').map(el => el.textContent);
            expect(codeBlocks[0]).toContain('export IMGBED_API_TOKEN="imgbed_secret_one"');
            expect(codeBlocks[1]).toContain(`bearer_token_env_var = "${MCP_TOKEN_ENV_VAR}"`);
            expect(codeBlocks[1]).not.toContain('imgbed_secret_one');
            expect(mounted.find('.mcp-token-warning')).toBeNull();

            // Switching to AI Auto-Setup while already checked must immediately show the plaintext warning
            mounted.vm.activeClient = 'agent';
            await nextTick();
            expect(mounted.text()).toContain('imgbed_secret_one');
            const warningAlert = mounted.find('.mcp-token-warning');
            expect(warningAlert).not.toBeNull();
            expect(warningAlert.getAttribute('type')).toBe('warning');
            expect(warningAlert.getAttribute('title')).toBe('sysSecurity.mcpAgentTokenWarning');

            // Creating another token resets checkbox to unchecked so the new secret is never auto-filled
            mounted.props.recentToken = { id: 'tok-2', name: 'second-bot', token: 'imgbed_secret_two' };
            await nextTick();
            expect(mounted.vm.useRecentToken).toBe(false);
            expect(mounted.text()).not.toContain('imgbed_secret_two');
            expect(mounted.text()).toContain(MCP_TOKEN_PLACEHOLDER);
            expect(mounted.find('.mcp-token-warning')).toBeNull();

            // Opting in again on AI Auto-Setup fills token two and shows the warning
            mounted.vm.useRecentToken = true;
            await nextTick();
            expect(mounted.text()).toContain('imgbed_secret_two');
            expect(mounted.find('.mcp-token-warning')).not.toBeNull();

            // Deleting / clearing the token reverts to placeholder and hides toggle and warning
            mounted.props.recentToken = { id: '', name: '', token: '' };
            await nextTick();
            expect(mounted.vm.useRecentToken).toBe(false);
            expect(mounted.find('.mcp-token-toggle')).toBeNull();
            expect(mounted.find('.mcp-token-warning')).toBeNull();
            expect(mounted.text()).not.toContain('imgbed_secret_two');
            expect(mounted.text()).toContain(MCP_TOKEN_PLACEHOLDER);

            // Whitespace-only token does not expose opt-in toggle or warning
            mounted.props.recentToken = { id: 'tok-blank', name: 'blank', token: '   ' };
            await nextTick();
            expect(mounted.find('.mcp-token-toggle')).toBeNull();
            expect(mounted.find('.mcp-token-warning')).toBeNull();

            // Closing the dialog keeps content mounted during leave animation until handleGuideClosed runs
            mounted.vm.guideVisible = false;
            await nextTick();
            expect(mounted.find('.mcp-dialog-body')).not.toBeNull();
            mounted.vm.handleGuideClosed();
            await nextTick();
            expect(mounted.find('.mcp-dialog-body')).toBeNull();
        } finally {
            mounted.unmount();
        }
    });

    it('updates probe status with protocol version only and prevents concurrent duplicate requests', async () => {
        let resolveInit;
        fetchWithAuth.mockImplementationOnce(() => new Promise(resolve => { resolveInit = resolve; }));

        const t = vi.fn((key, params) => (params ? `${key}:${JSON.stringify(params)}` : key));
        const mounted = mountTemplate(McpConfigGuide, 'src/components/config/McpConfigGuide.vue', {
            globals: { $message: { success: vi.fn(), error: vi.fn() } },
            t,
        });

        try {
            const firstRun = mounted.vm.runProbe();
            const secondRun = mounted.vm.runProbe();
            expect(mounted.vm.probing).toBe(true);
            expect(fetchWithAuth).toHaveBeenCalledTimes(1);

            resolveInit(jsonResponse({
                jsonrpc: '2.0',
                id: 1,
                result: { protocolVersion: '2025-03-26' },
            }));
            await Promise.all([firstRun, secondRun]);
            await nextTick();

            expect(mounted.vm.probing).toBe(false);
            expect(mounted.vm.probeResult).toEqual({
                status: 'ok',
                protocolVersion: '2025-03-26',
                serverInfo: null,
            });
            const okAlert = mounted.find('.mcp-probe-alert');
            expect(okAlert.getAttribute('type')).toBe('success');
            expect(okAlert.getAttribute('title')).toBe('sysSecurity.mcpProbeSuccess:{"protocolVersion":"2025-03-26"}');

            // Legacy backend returns 404
            fetchWithAuth.mockResolvedValueOnce(jsonResponse({}, 404));
            await mounted.vm.runProbe();
            await nextTick();
            expect(mounted.vm.probeResult.status).toBe('unsupported');
            const unsupportedAlert = mounted.find('.mcp-probe-alert');
            expect(unsupportedAlert.getAttribute('type')).toBe('warning');
            expect(unsupportedAlert.getAttribute('title')).toBe('sysSecurity.mcpProbeUnsupported');

            // Error status formats HTTP status fallback when no detail message is returned
            fetchWithAuth.mockResolvedValueOnce(jsonResponse({}, 502));
            await mounted.vm.runProbe();
            await nextTick();
            expect(mounted.vm.probeResult).toMatchObject({ status: 'error', httpStatus: 502 });
            const errorAlert = mounted.find('.mcp-probe-alert');
            expect(errorAlert.getAttribute('type')).toBe('error');
            expect(errorAlert.getAttribute('title')).toBe('sysSecurity.mcpProbeFailedDetail:{"message":"HTTP 502"}');
        } finally {
            mounted.unmount();
        }
    });

    it('syncs selected MCP client with Vuex store and falls back to agent for invalid values', async () => {
        const getters = reactive({ mcpClient: 'claudeCode' });
        const commit = vi.fn((mutation, value) => {
            if (mutation === 'setMcpClient') getters.mcpClient = value;
        });
        const mounted = mountTemplate(McpConfigGuide, 'src/components/config/McpConfigGuide.vue', {
            globals: {
                $store: { getters, commit },
                $message: { success: vi.fn(), error: vi.fn() },
            },
        });

        try {
            mounted.vm.openGuideDialog();
            await nextTick();
            expect(mounted.vm.activeClient).toBe('claudeCode');
            expect(mounted.text()).toContain('claude mcp add --transport http');

            mounted.vm.activeClient = 'codex';
            await nextTick();
            expect(commit).toHaveBeenCalledWith('setMcpClient', 'codex');
            expect(mounted.vm.activeClient).toBe('codex');

            mounted.vm.activeClient = 'unknown-client';
            await nextTick();
            expect(commit).toHaveBeenCalledWith('setMcpClient', 'agent');
            expect(mounted.vm.activeClient).toBe('agent');
        } finally {
            mounted.unmount();
        }
    });

    it('copies endpoint and snippets via clipboard API, supports dialog-safe fallback, and reports copy failures', async () => {
        const writeText = vi.fn().mockResolvedValue(undefined);
        vi.stubGlobal('navigator', { clipboard: { writeText } });
        const $message = { success: vi.fn(), error: vi.fn() };
        const mounted = mountTemplate(McpConfigGuide, 'src/components/config/McpConfigGuide.vue', {
            globals: { $message },
        });

        try {
            await mounted.vm.copyText('https://img.example.com/api/mcp');
            expect(writeText).toHaveBeenCalledWith('https://img.example.com/api/mcp');
            expect($message.success).toHaveBeenCalledWith('sysSecurity.mcpCopied');

            writeText.mockRejectedValueOnce(new Error('denied'));
            await mounted.vm.copyText('snippet');
            expect($message.error).toHaveBeenCalledWith('sysSecurity.copyFailed');

            // Non-HTTPS fallback appends temporary textarea inside open dialog body to avoid focus trap
            vi.stubGlobal('navigator', {});
            mounted.vm.openGuideDialog();
            await nextTick();
            const dialogBody = mounted.find('.mcp-dialog-body');
            let appendedParent = null;
            const execCommand = vi.fn(() => {
                const ta = dialogBody.querySelector('textarea');
                appendedParent = ta?.parentElement || null;
                return true;
            });
            document.execCommand = execCommand;
            await mounted.vm.copyText('fallback-snippet');
            expect(execCommand).toHaveBeenCalledWith('copy');
            expect(appendedParent).toBe(dialogBody);
            expect(dialogBody.querySelector('textarea')).toBeNull();
        } finally {
            delete document.execCommand;
            vi.unstubAllGlobals();
            mounted.unmount();
        }
    });

    it('preserves createdToken through post-create KV lag and clears it on delete, reload absence, or leaving the page', async () => {
        const ctx = {
            apiTokens: [
                { id: 'tok-1', name: 'mcp-bot' },
                { id: 'tok-other', name: 'other-bot' },
            ],
            tokenLoading: false,
            showCreateTokenDialog: true,
            showTokenResultDialog: false,
            newToken: {
                name: 'fresh-bot',
                owner: '',
                permissions: ['upload'],
                neverExpire: true,
                expirationValue: 1,
                expirationUnit: 'd',
                autoDelete: false,
            },
            createdToken: { id: 'tok-1', name: 'mcp-bot', token: 'imgbed_ephemeral_secret' },
            $refs: { tokenForm: { validate: cb => cb(true) } },
            $t: key => key,
            $confirm: vi.fn().mockResolvedValue(undefined),
            $message: { success: vi.fn(), error: vi.fn() },
            loadApiTokens: SysCogSecurity.methods.loadApiTokens,
        };

        // Deleting an unrelated token keeps createdToken intact
        fetchWithAuth
            .mockResolvedValueOnce(jsonResponse({ success: true }, 200))
            .mockResolvedValueOnce(jsonResponse({ tokens: [{ id: 'tok-1', name: 'mcp-bot' }] }, 200));
        await SysCogSecurity.methods.deleteToken.call(ctx, 'tok-other');
        expect(ctx.createdToken.token).toBe('imgbed_ephemeral_secret');

        // Deleting the created token by ID clears plaintext immediately
        fetchWithAuth
            .mockResolvedValueOnce(jsonResponse({ success: true }, 200))
            .mockResolvedValueOnce(jsonResponse({ tokens: [] }, 200));
        await SysCogSecurity.methods.deleteToken.call(ctx, 'tok-1');
        expect(ctx.createdToken).toEqual({ id: '', name: '', token: '' });

        // Creating a token whose immediate GET reload lags (KV eventual consistency) must keep createdToken
        fetchWithAuth
            .mockResolvedValueOnce(jsonResponse({ tokenId: 'tok-new', name: 'fresh-bot', token: 'imgbed_fresh_secret' }, 200))
            .mockResolvedValueOnce(jsonResponse({ tokens: [] }, 200));
        SysCogSecurity.methods.createToken.call(ctx);
        await new Promise(resolve => setTimeout(resolve, 0));
        expect(ctx.createdToken).toEqual({ id: 'tok-new', name: 'fresh-bot', token: 'imgbed_fresh_secret' });

        // Fallback deletion match when backend omits id on create
        ctx.apiTokens = [{ id: 'tok-no-id', name: 'legacy-bot' }];
        ctx.createdToken = { id: '', name: 'legacy-bot', token: 'imgbed_legacy_secret' };
        ctx.showTokenResultDialog = false;
        fetchWithAuth
            .mockResolvedValueOnce(jsonResponse({ success: true }, 200))
            .mockResolvedValueOnce(jsonResponse({ tokens: [] }, 200));
        await SysCogSecurity.methods.deleteToken.call(ctx, 'tok-no-id');
        expect(ctx.createdToken).toEqual({ id: '', name: '', token: '' });

        // Cleared if token disappears from server list after result dialog is closed (e.g. auto-deleted after expiration)
        ctx.createdToken = { id: 'tok-expired', name: 'short', token: 'imgbed_exp_secret' };
        ctx.showTokenResultDialog = false;
        fetchWithAuth.mockResolvedValueOnce(jsonResponse({ tokens: [{ id: 'tok-other', name: 'other' }] }, 200));
        await SysCogSecurity.methods.loadApiTokens.call(ctx);
        expect(ctx.createdToken).toEqual({ id: '', name: '', token: '' });

        // Cleared when leaving the Security Settings page
        ctx.createdToken = { id: 'tok-2', name: 'leave-bot', token: 'imgbed_leave_secret' };
        SysCogSecurity.beforeUnmount.call(ctx);
        expect(ctx.createdToken).toEqual({ id: '', name: '', token: '' });
    });
});
