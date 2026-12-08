import { nextTick, reactive } from 'vue';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { compileTemplate, parse } from 'vue/compiler-sfc';
vi.mock('@/utils/fetchWithAuth', () => ({ default: vi.fn() }));
import fetchWithAuth from '@/utils/fetchWithAuth';
import {
    MCP_DEFAULT_PROTOCOL_VERSION,
    MCP_DOCS_URL,
    MCP_ENDPOINT_PATH,
    MCP_PERMISSION_TOOLS,
    MCP_TOKEN_ENV_VAR,
    MCP_TOKEN_PLACEHOLDER,
    buildMcpClientConfigs,
    buildMcpEndpointUrl,
    probeMcpEndpoint,
} from '@/utils/mcpConfig';
import McpConfigGuide from '@/components/config/McpConfigGuide.vue';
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

    it('substitutes a provided token into CLI and generic templates while keeping Codex config.toml env-var based', () => {
        const endpoint = 'https://img.example.com/api/mcp';
        const token = 'imgbed_live_token_123';
        const configs = buildMcpClientConfigs(endpoint, { token });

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

    it('documents all 15 backend MCP tools grouped by API token permissions and public access', () => {
        const byKey = Object.fromEntries(MCP_PERMISSION_TOOLS.map(item => [item.key, item.tools]));
        expect(byKey.upload).toEqual(['upload_file']);
        expect(byKey.list).toEqual(['list_files', 'get_file_info']);
        expect(byKey.delete).toEqual(['delete_file', 'delete_files']);
        expect(byKey.manage).toEqual([
            'update_file_metadata',
            'rename_file',
            'move_file',
            'get_file_tags',
            'update_file_tags',
            'list_tags',
            'get_quota',
        ]);
        expect(byKey.public).toEqual(['list_channels', 'get_directory_tree', 'get_random_file']);
        const totalTools = MCP_PERMISSION_TOOLS.reduce((sum, item) => sum + item.tools.length, 0);
        expect(totalTools).toBe(15);
    });
});

describe('MCP connectivity probe', () => {
    it('runs initialize followed by tools/list and returns protocol version and tool count', async () => {
        fetchWithAuth
            .mockResolvedValueOnce(jsonResponse({
                jsonrpc: '2.0',
                id: 1,
                result: {
                    protocolVersion: '2025-03-26',
                    serverInfo: { name: 'cloudflare-imgbed', version: '2.7.9' },
                },
            }))
            .mockResolvedValueOnce(jsonResponse({
                jsonrpc: '2.0',
                id: 2,
                result: {
                    tools: [{ name: 'upload_file' }, { name: 'list_files' }],
                },
            }));

        const result = await probeMcpEndpoint();

        expect(fetchWithAuth).toHaveBeenCalledTimes(2);
        const [firstUrl, firstOpts] = fetchWithAuth.mock.calls[0];
        expect(firstUrl).toBe('/api/mcp');
        expect(firstOpts.method).toBe('POST');
        expect(JSON.parse(firstOpts.body)).toEqual({
            jsonrpc: '2.0',
            id: 1,
            method: 'initialize',
            params: {
                protocolVersion: MCP_DEFAULT_PROTOCOL_VERSION,
                capabilities: {},
                clientInfo: { name: 'sanyue-imghub-web', version: '1.0.0' },
            },
        });

        const [secondUrl, secondOpts] = fetchWithAuth.mock.calls[1];
        expect(secondUrl).toBe('/api/mcp');
        expect(JSON.parse(secondOpts.body)).toEqual({
            jsonrpc: '2.0',
            id: 2,
            method: 'tools/list',
        });

        expect(result).toEqual({
            status: 'ok',
            protocolVersion: '2025-03-26',
            serverInfo: { name: 'cloudflare-imgbed', version: '2.7.9' },
            toolCount: 2,
            toolNames: ['upload_file', 'list_files'],
        });
    });

    it('reports unsupported for legacy backends returning 404, 405, HTML, or non-JSON-RPC payloads', async () => {
        for (const response of [
            jsonResponse({ error: 'Not Found' }, 404),
            jsonResponse({ error: 'Method Not Allowed' }, 405),
            invalidJsonResponse(200),
            jsonResponse({ ok: true }, 200),
            jsonResponse({ jsonrpc: '2.0', id: 1, result: null }, 200),
        ]) {
            fetchWithAuth.mockReset();
            fetchWithAuth.mockResolvedValueOnce(response);
            const result = await probeMcpEndpoint();
            expect(result.status).toBe('unsupported');
            expect(fetchWithAuth).toHaveBeenCalledTimes(1);
        }
    });

    it('reports unsupported when tools/list returns a malformed payload', async () => {
        fetchWithAuth
            .mockResolvedValueOnce(jsonResponse({
                jsonrpc: '2.0',
                id: 1,
                result: { protocolVersion: '2025-03-26' },
            }))
            .mockResolvedValueOnce(jsonResponse({
                jsonrpc: '2.0',
                id: 2,
                result: { tools: 'not-an-array' },
            }));

        const result = await probeMcpEndpoint();
        expect(result.status).toBe('unsupported');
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

        fetchWithAuth
            .mockResolvedValueOnce(jsonResponse({
                jsonrpc: '2.0',
                id: 1,
                result: { protocolVersion: '2025-03-26' },
            }))
            .mockResolvedValueOnce(jsonResponse({}, 503));
        expect(await probeMcpEndpoint()).toEqual({ status: 'error', httpStatus: 503, message: '' });
    });
});

describe('McpConfigGuide component and SysCogSecurity integration', () => {
    it('renders endpoint, client templates, recent token toggle, and permission mapping', async () => {
        const $message = { success: vi.fn(), error: vi.fn(), warning: vi.fn() };
        const mounted = mountTemplate(McpConfigGuide, 'src/components/config/McpConfigGuide.vue', {
            props: { recentToken: { name: '', token: '' } },
            globals: { $message },
        });

        try {
            expect(mounted.text()).toContain(MCP_TOKEN_PLACEHOLDER);
            expect(mounted.text()).toContain('upload_file');
            expect(mounted.text()).toContain('get_random_file');
            expect(mounted.find('.mcp-token-toggle')).toBeNull();

            // Providing a freshly created token exposes the optional fill toggle, defaulting to placeholder
            mounted.props.recentToken = { name: 'codex-bot', token: 'imgbed_fresh_secret' };
            await nextTick();
            expect(mounted.find('.mcp-token-toggle')).not.toBeNull();
            expect(mounted.text()).not.toContain('imgbed_fresh_secret');

            mounted.vm.useRecentToken = true;
            await nextTick();
            expect(mounted.text()).toContain('imgbed_fresh_secret');

            // Clearing the token automatically reverts to placeholder
            mounted.props.recentToken = { name: '', token: '' };
            await nextTick();
            expect(mounted.vm.useRecentToken).toBe(false);
            expect(mounted.text()).not.toContain('imgbed_fresh_secret');
            expect(mounted.text()).toContain(MCP_TOKEN_PLACEHOLDER);

            // Defaults to AI Agent auto-setup prompt
            expect(mounted.vm.activeClient).toBe('agent');
            expect(mounted.text()).toContain('sysSecurity.mcpAgentIntro');
            expect(mounted.text()).toContain(MCP_DOCS_URL);

            // Switch clients between agent, codex, claudeCode, and generic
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

    it('updates probe status on connectivity check and prevents concurrent duplicate requests', async () => {
        let resolveInit;
        fetchWithAuth
            .mockImplementationOnce(() => new Promise(resolve => { resolveInit = resolve; }))
            .mockResolvedValueOnce(jsonResponse({
                jsonrpc: '2.0',
                id: 2,
                result: { tools: [{ name: 'upload_file' }, { name: 'list_files' }, { name: 'get_quota' }] },
            }));

        const mounted = mountTemplate(McpConfigGuide, 'src/components/config/McpConfigGuide.vue', {
            globals: { $message: { success: vi.fn(), error: vi.fn() } },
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
            expect(mounted.vm.probeResult).toMatchObject({
                status: 'ok',
                protocolVersion: '2025-03-26',
                toolCount: 3,
            });
            const okAlert = mounted.find('[data-stub="el-alert"]');
            expect(okAlert.getAttribute('type')).toBe('success');
            expect(okAlert.getAttribute('title')).toBe('sysSecurity.mcpProbeSuccess');

            // Legacy backend returns 404
            fetchWithAuth.mockResolvedValueOnce(jsonResponse({}, 404));
            await mounted.vm.runProbe();
            await nextTick();
            expect(mounted.vm.probeResult.status).toBe('unsupported');
            const unsupportedAlert = mounted.find('[data-stub="el-alert"]');
            expect(unsupportedAlert.getAttribute('type')).toBe('warning');
            expect(unsupportedAlert.getAttribute('title')).toBe('sysSecurity.mcpProbeUnsupported');

            // Error status formats HTTP status fallback when no detail message is returned
            fetchWithAuth.mockResolvedValueOnce(jsonResponse({}, 502));
            await mounted.vm.runProbe();
            await nextTick();
            expect(mounted.vm.probeResult).toMatchObject({ status: 'error', httpStatus: 502 });
            const errorAlert = mounted.find('[data-stub="el-alert"]');
            expect(errorAlert.getAttribute('type')).toBe('error');
            expect(errorAlert.getAttribute('title')).toBe('sysSecurity.mcpProbeFailedDetail');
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

    it('copies endpoint and snippets via clipboard API and reports copy failures', async () => {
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
        } finally {
            vi.unstubAllGlobals();
            mounted.unmount();
        }
    });

    it('mounts McpConfigGuide directly after the API token table in SysCogSecurity.vue', () => {
        const source = readFileSync(resolve(process.cwd(), 'src/components/config/SysCogSecurity.vue'), 'utf8');
        const { descriptor, errors } = parse(source, { filename: 'SysCogSecurity.vue' });
        const compiled = compileTemplate({
            source: descriptor.template.content,
            filename: 'SysCogSecurity.vue',
            id: 'sys-security-mcp',
        });
        expect(errors).toEqual([]);
        expect(compiled.errors).toEqual([]);
        const tokenTableIndex = descriptor.template.content.indexOf('token-table-container');
        const mcpGuideIndex = descriptor.template.content.indexOf('McpConfigGuide');
        const uploadMgmtIndex = descriptor.template.content.indexOf('sysSecurity.uploadManagement');
        expect(tokenTableIndex).toBeGreaterThan(-1);
        expect(mcpGuideIndex).toBeGreaterThan(tokenTableIndex);
        expect(uploadMgmtIndex).toBeGreaterThan(mcpGuideIndex);
    });
});
