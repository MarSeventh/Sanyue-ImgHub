<template>
    <div class="mcp-config-guide">
        <h4 class="second-title mcp-title">
            {{ $t('sysSecurity.mcpTitle') }}
            <el-tooltip
                :content="$t('sysSecurity.mcpTooltip')"
                placement="top"
                :popper-style="tooltipPopperStyle"
            >
                <font-awesome-icon icon="question-circle" class="mcp-help-icon" />
            </el-tooltip>
        </h4>

        <el-form class="mcp-form" label-width="120px" @submit.prevent>
            <el-form-item :label="$t('sysSecurity.mcpEndpointLabel')">
                <el-input :model-value="endpointUrl" readonly class="mcp-endpoint-input">
                    <template #append>
                        <el-button @click="copyText(endpointUrl)">
                            <font-awesome-icon icon="copy" class="mcp-btn-icon" />
                            {{ $t('common.copy') }}
                        </el-button>
                    </template>
                </el-input>

                <div class="mcp-actions">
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
                    <el-button
                        size="small"
                        plain
                        class="mcp-guide-btn"
                        @click="openGuideDialog"
                    >
                        <font-awesome-icon icon="book" class="mcp-btn-icon" />
                        {{ $t('sysSecurity.mcpGuideBtn') }}
                    </el-button>
                </div>

                <el-alert
                    v-if="probeResult"
                    :type="probeAlertType"
                    :title="probeAlertTitle"
                    show-icon
                    :closable="false"
                    class="mcp-probe-alert"
                />
            </el-form-item>
        </el-form>

        <el-dialog
            v-model="guideVisible"
            :title="$t('sysSecurity.mcpGuideTitle')"
            class="mcp-guide-dialog"
            width="min(680px, 92vw)"
            align-center
            append-to-body
            destroy-on-close
            @closed="handleGuideClosed"
        >
            <div v-if="dialogRendered" ref="dialogBody" class="mcp-dialog-body">
                <div class="mcp-client-bar">
                    <el-radio-group v-model="activeClient" size="small" class="mcp-client-group">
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

                <el-alert
                    v-if="showAgentTokenWarning"
                    type="warning"
                    :title="$t('sysSecurity.mcpAgentTokenWarning')"
                    show-icon
                    :closable="false"
                    class="mcp-token-warning"
                />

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

                <div class="mcp-docs-row">
                    <a
                        :href="docsUrl"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="mcp-docs-link"
                    >
                        <font-awesome-icon icon="external-link-alt" class="mcp-btn-icon" />
                        {{ $t('sysSecurity.mcpDocsLink') }}
                    </a>
                </div>
            </div>
        </el-dialog>
    </div>
</template>

<script>
import {
    buildMcpClientConfigs,
    buildMcpEndpointUrl,
    getMcpDocsUrl,
    probeMcpEndpoint,
} from '@/utils/mcpConfig';

const VALID_CLIENTS = new Set(['agent', 'codex', 'claudeCode', 'generic']);
const TOOLTIP_POPPER_STYLE = Object.freeze({
    maxWidth: 'min(320px, calc(100vw - 32px))',
    lineHeight: '1.5',
});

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
            guideVisible: false,
            dialogRendered: false,
            localClient: 'agent',
            useRecentToken: false,
            probing: false,
            probeResult: null,
            tooltipPopperStyle: TOOLTIP_POPPER_STYLE,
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
        docsUrl() {
            return getMcpDocsUrl(this.$i18n?.locale);
        },
        hasRecentToken() {
            return typeof this.recentToken?.token === 'string' && this.recentToken.token.trim().length > 0;
        },
        recentTokenIdentity() {
            if (!this.hasRecentToken) return '';
            return `${this.recentToken.id || ''}:${this.recentToken.token.trim()}`;
        },
        activeToken() {
            return this.useRecentToken && this.hasRecentToken ? this.recentToken.token.trim() : '';
        },
        showAgentTokenWarning() {
            return this.activeClient === 'agent' && this.useRecentToken && this.hasRecentToken;
        },
        clientConfigs() {
            return buildMcpClientConfigs(this.endpointUrl, {
                token: this.activeToken,
                docsUrl: this.docsUrl,
            });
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
        recentTokenIdentity() {
            // Reset opt-in whenever the token is cleared or replaced by a newly created token.
            this.useRecentToken = false;
        },
    },
    beforeUnmount() {
        this.useRecentToken = false;
        this.guideVisible = false;
        this.dialogRendered = false;
    },
    methods: {
        openGuideDialog() {
            this.dialogRendered = true;
            this.guideVisible = true;
        },
        handleGuideClosed() {
            this.dialogRendered = false;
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
                    const container = (this.guideVisible && this.$refs.dialogBody) || document.body;
                    const textarea = document.createElement('textarea');
                    textarea.value = text;
                    textarea.style.position = 'fixed';
                    textarea.style.opacity = '0';
                    container.appendChild(textarea);
                    try {
                        textarea.select();
                        const ok = document.execCommand('copy');
                        if (!ok) throw new Error('copy command rejected');
                    } finally {
                        container.removeChild(textarea);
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
    gap: 6px;
    text-align: start;
    margin-left: 0;
    margin-bottom: 16px;
    padding-bottom: 8px;
    border-bottom: 1px solid var(--el-border-color-lighter);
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

.mcp-actions {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
}

.mcp-actions :deep(.el-button + .el-button) {
    margin-left: 0;
}

:global(html.dark) .mcp-guide-btn:hover,
:global(html.dark) .mcp-guide-btn:focus {
    color: var(--el-text-color-primary);
    border-color: var(--primary-color-accent);
}

.mcp-probe-alert {
    max-width: 560px;
}

.mcp-probe-alert :deep(.el-alert__content),
.mcp-token-warning :deep(.el-alert__content) {
    min-width: 0;
}

.mcp-probe-alert :deep(.el-alert__title),
.mcp-token-warning :deep(.el-alert__title) {
    overflow-wrap: anywhere;
}

.mcp-dialog-body {
    display: flex;
    flex-direction: column;
    gap: 12px;
    text-align: left;
    min-width: 0;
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

.mcp-client-group {
    max-width: 100%;
}

.mcp-token-toggle {
    margin-right: 0;
    max-width: 100%;
    height: auto;
}

.mcp-token-toggle :deep(.el-checkbox__label) {
    white-space: normal;
    line-height: 1.4;
    overflow-wrap: anywhere;
}

.mcp-token-warning {
    width: 100%;
    box-sizing: border-box;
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
    gap: 8px;
    padding: 6px 12px;
    border-bottom: 1px solid var(--glass-header-border);
    background-color: var(--glass-header-bg);
}

.mcp-snippet-title {
    font-size: 12px;
    font-weight: 500;
    color: var(--el-text-color-secondary);
    min-width: 0;
    overflow-wrap: anywhere;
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

.mcp-docs-row {
    display: flex;
    align-items: center;
    padding-top: 2px;
}

.mcp-docs-link {
    display: inline-flex;
    align-items: center;
    font-size: 13px;
    color: var(--el-color-primary);
    text-decoration: none;
}

.mcp-docs-link:hover {
    text-decoration: underline;
}

:global(html.dark) .mcp-docs-link {
    color: var(--primary-color-accent);
}

@media (max-width: 768px) {
    .mcp-endpoint-input,
    .mcp-probe-alert {
        max-width: 100%;
    }
}

@media (max-width: 560px) {
    .mcp-client-group {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 6px;
        width: 100%;
    }

    .mcp-client-group :deep(.el-radio-button) {
        width: 100%;
    }

    .mcp-client-group :deep(.el-radio-button__inner) {
        width: 100%;
        outline: none;
        border: 1px solid var(--el-border-color) !important;
        border-radius: var(--el-border-radius-small) !important;
        box-shadow: none !important;
        padding-left: 8px;
        padding-right: 8px;
        overflow: hidden;
        text-overflow: ellipsis;
    }

    .mcp-client-group :deep(.el-radio-button__original-radio:focus-visible + .el-radio-button__inner) {
        outline: 2px solid var(--el-color-primary);
        outline-offset: 1px;
    }

    .mcp-client-group :deep(.el-radio-button.is-active .el-radio-button__inner) {
        border-color: var(--el-color-primary) !important;
    }
}
</style>
