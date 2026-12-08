<template>
    <div class="mcp-config-guide">
        <h4 class="second-title mcp-title">
            <span class="mcp-title-left">
                {{ $t('sysSecurity.mcpTitle') }}
                <el-tooltip :content="$t('sysSecurity.mcpTooltip')" placement="top">
                    <font-awesome-icon icon="question-circle" class="mcp-help-icon" />
                </el-tooltip>
            </span>
            <el-button
                size="small"
                type="primary"
                plain
                :loading="probing"
                @click="runProbe"
            >
                <font-awesome-icon v-if="!probing" icon="link" class="mcp-btn-icon" />
                {{ $t('sysSecurity.mcpTestBtn') }}
            </el-button>
        </h4>

        <el-form class="mcp-form" label-width="120px" @submit.prevent>
            <!-- 端点地址与连通性状态 -->
            <el-form-item :label="$t('sysSecurity.mcpEndpointLabel')">
                <el-input :model-value="endpointUrl" readonly class="mcp-endpoint-input">
                    <template #append>
                        <el-button @click="copyText(endpointUrl)">
                            <font-awesome-icon icon="copy" class="mcp-btn-icon" />
                            {{ $t('common.copy') }}
                        </el-button>
                    </template>
                </el-input>

                <el-alert
                    v-if="probeResult"
                    :type="probeAlertType"
                    :title="probeAlertTitle"
                    show-icon
                    :closable="false"
                    class="mcp-probe-alert"
                />
            </el-form-item>

            <!-- 客户端配置模板 -->
            <el-form-item>
                <div class="mcp-client-bar">
                    <el-radio-group v-model="activeClient" size="small">
                        <el-radio-button value="agent">{{ $t('sysSecurity.mcpClientAgent') }}</el-radio-button>
                        <el-radio-button value="codex">Codex</el-radio-button>
                        <el-radio-button value="claudeCode">Claude Code</el-radio-button>
                        <el-radio-button value="generic">{{ $t('sysSecurity.mcpClientGeneric') }}</el-radio-button>
                    </el-radio-group>

                    <el-checkbox
                        v-if="hasRecentToken"
                        v-model="useRecentToken"
                        size="small"
                        class="mcp-token-toggle"
                    >
                        {{ $t('sysSecurity.mcpUseRecentToken', { name: recentToken.name }) }}
                    </el-checkbox>
                </div>

                <div v-if="activeClient === 'agent'" class="mcp-agent-intro">
                    {{ $t('sysSecurity.mcpAgentIntro') }}
                </div>

                <div v-for="snippet in activeSnippets" :key="snippet.key" class="mcp-snippet">
                    <div class="mcp-snippet-header">
                        <span class="mcp-snippet-title">{{ snippet.title }}</span>
                        <el-button size="small" text type="primary" @click="copyText(snippet.content)">
                            <font-awesome-icon icon="copy" class="mcp-btn-icon" />
                            {{ $t('common.copy') }}
                        </el-button>
                    </div>
                    <pre class="mcp-code-block" :class="{ 'is-wrap': snippet.wrap }"><code>{{ snippet.content }}</code></pre>
                </div>

                <div class="mcp-hint">
                    <font-awesome-icon icon="info-circle" class="mcp-hint-icon" />
                    <span>{{ $t('sysSecurity.mcpAuthHint') }}</span>
                </div>
            </el-form-item>

            <!-- 权限与工具对照 -->
            <el-form-item :label="$t('sysSecurity.mcpPermissionTitle')">
                <div class="mcp-perm-list">
                    <div v-for="group in permissionTools" :key="group.key" class="mcp-perm-row">
                        <el-tag
                            size="small"
                            :type="group.key === 'public' ? 'info' : 'primary'"
                            class="mcp-perm-badge"
                        >
                            {{ getPermissionGroupLabel(group.key) }}
                        </el-tag>
                        <div class="mcp-tool-list">
                            <el-tag
                                v-for="tool in group.tools"
                                :key="tool"
                                size="small"
                                type="info"
                                effect="plain"
                                class="mcp-tool-tag"
                            >
                                {{ tool }}
                            </el-tag>
                        </div>
                    </div>
                </div>
            </el-form-item>
        </el-form>
    </div>
</template>

<script>
import {
    MCP_PERMISSION_TOOLS,
    buildMcpClientConfigs,
    buildMcpEndpointUrl,
    probeMcpEndpoint,
} from '@/utils/mcpConfig';

const VALID_CLIENTS = new Set(['agent', 'codex', 'claudeCode', 'generic']);

export default {
    name: 'McpConfigGuide',
    props: {
        recentToken: {
            type: Object,
            default: null,
        },
    },
    data() {
        return {
            localClient: 'agent',
            useRecentToken: false,
            probing: false,
            probeResult: null,
            permissionTools: MCP_PERMISSION_TOOLS,
        };
    },
    computed: {
        activeClient: {
            get() {
                const stored = this.$store?.getters?.mcpClient;
                return VALID_CLIENTS.has(stored) ? stored : this.localClient;
            },
            set(value) {
                const next = VALID_CLIENTS.has(value) ? value : 'agent';
                this.localClient = next;
                this.$store?.commit?.('setMcpClient', next);
            },
        },
        endpointUrl() {
            return buildMcpEndpointUrl();
        },
        hasRecentToken() {
            return Boolean(this.recentToken?.token);
        },
        activeToken() {
            return this.useRecentToken && this.hasRecentToken ? this.recentToken.token : '';
        },
        clientConfigs() {
            return buildMcpClientConfigs(this.endpointUrl, { token: this.activeToken });
        },
        activeSnippets() {
            if (this.activeClient === 'agent') {
                return [
                    {
                        key: 'agent-prompt',
                        title: this.$t('sysSecurity.mcpAgentPromptTitle'),
                        content: this.clientConfigs.agent.prompt,
                        wrap: true,
                    },
                ];
            }
            if (this.activeClient === 'codex') {
                return [
                    {
                        key: 'codex-cli',
                        title: this.$t('sysSecurity.mcpCodexCliTitle'),
                        content: this.clientConfigs.codex.cli,
                    },
                    {
                        key: 'codex-toml',
                        title: '~/.codex/config.toml',
                        content: this.clientConfigs.codex.toml,
                    },
                ];
            }
            if (this.activeClient === 'claudeCode') {
                return [
                    {
                        key: 'claude-cli',
                        title: this.$t('sysSecurity.mcpClaudeCliTitle'),
                        content: this.clientConfigs.claudeCode.cli,
                    },
                ];
            }
            return [
                {
                    key: 'generic-json',
                    title: this.$t('sysSecurity.mcpGenericJsonTitle'),
                    content: this.clientConfigs.generic.json,
                },
            ];
        },
        probeAlertType() {
            if (this.probeResult?.status === 'ok') return 'success';
            if (this.probeResult?.status === 'unsupported') return 'warning';
            return 'error';
        },
        probeAlertTitle() {
            if (!this.probeResult) return '';
            if (this.probeResult.status === 'ok') {
                return this.$t('sysSecurity.mcpProbeSuccess', {
                    protocolVersion: this.probeResult.protocolVersion,
                    count: this.probeResult.toolCount,
                });
            }
            if (this.probeResult.status === 'unsupported') {
                return this.$t('sysSecurity.mcpProbeUnsupported');
            }
            const detail = this.probeResult.message
                || (this.probeResult.httpStatus ? `HTTP ${this.probeResult.httpStatus}` : '');
            return detail
                ? this.$t('sysSecurity.mcpProbeFailedDetail', { message: detail })
                : this.$t('sysSecurity.mcpProbeFailed');
        },
    },
    watch: {
        hasRecentToken(available) {
            if (!available) {
                this.useRecentToken = false;
            }
        },
    },
    methods: {
        getPermissionGroupLabel(key) {
            const labelMap = {
                upload: this.$t('sysSecurity.permUpload'),
                list: this.$t('sysSecurity.permList'),
                delete: this.$t('sysSecurity.permDelete'),
                manage: this.$t('sysSecurity.permManage'),
                public: this.$t('sysSecurity.mcpPermPublic'),
            };
            return labelMap[key] || key;
        },
        async runProbe() {
            if (this.probing) return;
            this.probing = true;
            try {
                this.probeResult = await probeMcpEndpoint();
            } finally {
                this.probing = false;
            }
        },
        async copyText(text) {
            try {
                if (navigator.clipboard?.writeText) {
                    await navigator.clipboard.writeText(text);
                } else {
                    const textarea = document.createElement('textarea');
                    textarea.value = text;
                    textarea.style.position = 'fixed';
                    textarea.style.opacity = '0';
                    document.body.appendChild(textarea);
                    try {
                        textarea.select();
                        const ok = document.execCommand('copy');
                        if (!ok) throw new Error('copy command rejected');
                    } finally {
                        document.body.removeChild(textarea);
                    }
                }
                this.$message.success(this.$t('sysSecurity.mcpCopied'));
            } catch {
                this.$message.error(this.$t('sysSecurity.copyFailed'));
            }
        },
    },
};
</script>

<style scoped>
.mcp-config-guide {
    margin-top: 24px;
    text-align: left;
}

.mcp-title {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    text-align: start;
    margin-left: 0;
    margin-bottom: 16px;
    padding-bottom: 8px;
    border-bottom: 1px solid var(--el-border-color-lighter);
}

.mcp-title-left {
    display: inline-flex;
    align-items: center;
    gap: 6px;
}

.mcp-help-icon {
    cursor: pointer;
}

.mcp-btn-icon {
    margin-right: 5px;
}

.mcp-config-guide .mcp-form :deep(.el-form-item) {
    width: 100%;
    min-width: 0;
}

.mcp-config-guide .mcp-form :deep(.el-form-item__content) {
    display: flex;
    flex-direction: column;
    flex-wrap: nowrap;
    align-items: stretch;
    gap: 10px;
    width: 100%;
    max-width: 100%;
    min-width: 0;
    box-sizing: border-box;
}

.mcp-endpoint-input {
    max-width: 560px;
}

.mcp-probe-alert {
    max-width: 560px;
}

.mcp-client-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 10px;
    width: 100%;
    min-width: 0;
}

.mcp-token-toggle {
    margin-right: 0;
}

.mcp-agent-intro {
    font-size: 13px;
    line-height: 1.5;
    color: var(--el-text-color-regular);
}

.mcp-snippet {
    width: 100%;
    max-width: 100%;
    min-width: 0;
    box-sizing: border-box;
    border: 1px solid var(--glass-border);
    border-radius: 10px;
    overflow: hidden;
    background-color: var(--text-bg-color);
}

.mcp-snippet-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 6px 12px;
    border-bottom: 1px solid var(--glass-header-border);
    background-color: var(--glass-header-bg);
}

.mcp-snippet-title {
    font-size: 12px;
    font-weight: 500;
    color: var(--el-text-color-secondary);
}

.mcp-code-block {
    margin: 0;
    padding: 12px;
    max-width: 100%;
    box-sizing: border-box;
    overflow-x: auto;
    font-family: 'Courier New', monospace;
    font-size: 12px;
    line-height: 1.6;
    color: var(--el-text-color-primary);
    white-space: pre;
}

.mcp-code-block.is-wrap {
    white-space: pre-wrap;
    word-break: break-word;
}

.mcp-hint {
    display: flex;
    align-items: flex-start;
    gap: 6px;
    width: 100%;
    max-width: 100%;
    min-width: 0;
    box-sizing: border-box;
    font-size: 12px;
    line-height: 1.5;
    color: var(--el-text-color-secondary);
}

.mcp-hint span {
    min-width: 0;
    overflow-wrap: anywhere;
}

.mcp-hint-icon {
    margin-top: 2px;
    flex-shrink: 0;
}

.mcp-perm-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
    width: 100%;
    min-width: 0;
}

.mcp-perm-row {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    width: 100%;
    min-width: 0;
    box-sizing: border-box;
    padding: 8px 10px;
    border-radius: 8px;
    background-color: var(--text-bg-color);
}

.mcp-perm-badge {
    flex-shrink: 0;
    min-width: 68px;
    justify-content: center;
}

.mcp-tool-list {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
}

.mcp-tool-tag {
    font-family: 'Courier New', monospace;
}

@media (max-width: 768px) {
    .mcp-endpoint-input,
    .mcp-probe-alert {
        max-width: 100%;
    }

    .mcp-perm-row {
        flex-direction: column;
        gap: 6px;
    }
}
</style>
