import fetchWithAuth from '@/utils/fetchWithAuth';

export const MCP_ENDPOINT_PATH = '/api/mcp';
export const MCP_DOCS_URL = 'https://cfbed.sanyue.de/mcp/';
export const MCP_DEFAULT_PROTOCOL_VERSION = '2025-03-26';
export const MCP_DEFAULT_SERVER_NAME = 'imgbed';
export const MCP_TOKEN_PLACEHOLDER = '<YOUR_API_TOKEN>';
export const MCP_TOKEN_ENV_VAR = 'IMGBED_API_TOKEN';

export const MCP_PERMISSION_TOOLS = Object.freeze([
    { key: 'upload', tools: ['upload_file'] },
    { key: 'list', tools: ['list_files', 'get_file_info'] },
    { key: 'delete', tools: ['delete_file', 'delete_files'] },
    {
        key: 'manage',
        tools: [
            'update_file_metadata',
            'rename_file',
            'move_file',
            'get_file_tags',
            'update_file_tags',
            'list_tags',
            'get_quota',
        ],
    },
    { key: 'public', tools: ['list_channels', 'get_directory_tree', 'get_random_file'] },
]);

function escapeDoubleQuotedShell(value) {
    return String(value).replace(/[\\"$`]/g, '\\$&');
}

export function buildMcpEndpointUrl(origin) {
    const rawOrigin = origin === undefined
        ? (typeof window !== 'undefined' ? window.location.origin : '')
        : origin;
    const normalized = String(rawOrigin || '').trim().replace(/\/+$/, '');
    return normalized ? `${normalized}${MCP_ENDPOINT_PATH}` : MCP_ENDPOINT_PATH;
}

export function buildMcpClientConfigs(endpointUrl, options = {}) {
    const serverName = options.serverName || MCP_DEFAULT_SERVER_NAME;
    const envVar = options.envVar || MCP_TOKEN_ENV_VAR;
    const resolvedToken = typeof options.token === 'string' && options.token.trim()
        ? options.token.trim()
        : MCP_TOKEN_PLACEHOLDER;

    const escapedUrl = escapeDoubleQuotedShell(endpointUrl);
    const escapedToken = escapeDoubleQuotedShell(resolvedToken);
    const tomlUrl = JSON.stringify(endpointUrl);
    const tomlEnvVar = JSON.stringify(envVar);

    return {
        agent: {
            prompt: [
                `Set up the Streamable HTTP MCP server "${serverName}" from ${MCP_DOCS_URL}:`,
                `- Endpoint: ${endpointUrl}`,
                `- Authorization header: Bearer ${resolvedToken}`,
                `Configure it for my current client (prefer an environment variable for the token when supported, e.g. bearer_token_env_var in Codex) and verify the connection.`,
            ].join('\n'),
        },
        codex: {
            cli: [
                `export ${envVar}="${escapedToken}"`,
                `codex mcp add ${serverName} --url "${escapedUrl}" --bearer-token-env-var ${envVar}`,
            ].join('\n'),
            toml: [
                `[mcp_servers.${serverName}]`,
                `url = ${tomlUrl}`,
                `bearer_token_env_var = ${tomlEnvVar}`,
            ].join('\n'),
        },
        claudeCode: {
            cli: `claude mcp add --transport http ${serverName} "${escapedUrl}" --header "Authorization: Bearer ${escapedToken}"`,
        },
        generic: {
            json: JSON.stringify({
                mcpServers: {
                    [serverName]: {
                        url: endpointUrl,
                        headers: {
                            Authorization: `Bearer ${resolvedToken}`,
                        },
                    },
                },
            }, null, 2),
        },
    };
}

async function parseJsonRpcResponse(response) {
    if (!response.ok) {
        if (response.status === 404 || response.status === 405) {
            return { status: 'unsupported', httpStatus: response.status };
        }
        let message = '';
        try {
            const payload = await response.json();
            message = payload?.error?.message || (typeof payload?.error === 'string' ? payload.error : '');
        } catch {
            // Non-JSON error body; keep empty message for fallback formatting.
        }
        return { status: 'error', httpStatus: response.status, message };
    }

    let data;
    try {
        data = await response.json();
    } catch {
        return { status: 'unsupported', httpStatus: response.status };
    }

    if (!data || typeof data !== 'object' || data.jsonrpc !== '2.0') {
        return { status: 'unsupported', httpStatus: response.status };
    }

    if (data.error) {
        const message = data.error.message || String(data.error.code || '');
        return { status: 'error', httpStatus: response.status, message };
    }

    return { status: 'ok', result: data.result };
}

async function postJsonRpc(fetcher, body) {
    const response = await fetcher(MCP_ENDPOINT_PATH, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
        },
        body: JSON.stringify(body),
    });
    return parseJsonRpcResponse(response);
}

export async function probeMcpEndpoint(fetcher = fetchWithAuth) {
    try {
        const initResponse = await postJsonRpc(fetcher, {
            jsonrpc: '2.0',
            id: 1,
            method: 'initialize',
            params: {
                protocolVersion: MCP_DEFAULT_PROTOCOL_VERSION,
                capabilities: {},
                clientInfo: { name: 'sanyue-imghub-web', version: '1.0.0' },
            },
        });
        if (initResponse.status !== 'ok') return initResponse;
        if (!initResponse.result || typeof initResponse.result !== 'object') {
            return { status: 'unsupported' };
        }

        const toolsResponse = await postJsonRpc(fetcher, {
            jsonrpc: '2.0',
            id: 2,
            method: 'tools/list',
        });
        if (toolsResponse.status !== 'ok') return toolsResponse;
        if (!Array.isArray(toolsResponse.result?.tools)) {
            return { status: 'unsupported' };
        }

        const tools = toolsResponse.result.tools;
        return {
            status: 'ok',
            protocolVersion: initResponse.result.protocolVersion || MCP_DEFAULT_PROTOCOL_VERSION,
            serverInfo: initResponse.result.serverInfo || null,
            toolCount: tools.length,
            toolNames: tools.map(tool => tool?.name).filter(Boolean),
        };
    } catch (error) {
        return {
            status: 'error',
            message: error?.message || '',
        };
    }
}
