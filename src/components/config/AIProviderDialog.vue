<template>
    <el-dialog v-model="visible" :title="title" class="ai-provider" width="min(600px, 90vw)"
        align-center append-to-body :close-on-click-modal="false" :before-close="beforeClose"
        @close="abortRequest" @closed="$emit('close')">
        <AIModelPicker v-if="catalog" v-model="selected" :catalog="catalog" :models="models" :remaining="remaining" />
        <el-form v-else ref="form" :model="draft" :rules="rules" label-position="top" class="provider-form"
            :disabled="busy" @submit.prevent>
            <el-form-item prop="name" :label="$t('sysAI.name')">
                <el-input v-model="draft.name" maxlength="200" />
            </el-form-item>
            <el-form-item :label="$t('sysAI.protocol')">
                <el-select v-model="draft.protocol">
                    <el-option value="openai-compatible" label="OpenAI Chat Completions" />
                    <el-option value="openai-responses" label="OpenAI Responses" />
                    <el-option value="anthropic" label="Anthropic Messages" />
                </el-select>
            </el-form-item>
            <el-form-item prop="baseUrl">
                <template #label>Base URL
                    <el-tooltip :content="$t('sysAI.urlHint')" placement="top">
                        <font-awesome-icon icon="question-circle" />
                    </el-tooltip>
                </template>
                <el-input v-model="draft.baseUrl" maxlength="500"
                    :placeholder="draft.protocol === 'anthropic' ? 'https://api.anthropic.com/v1' : 'https://api.openai.com/v1'" />
            </el-form-item>
            <el-form-item prop="apiKey">
                <template #label>API Key
                    <el-tooltip :content="$t('sysAI.credentialHint')" placement="top">
                        <font-awesome-icon icon="question-circle" />
                    </el-tooltip>
                </template>
                <el-input v-model="draft.apiKey" type="password" show-password autocomplete="new-password"
                    :placeholder="keyPlaceholder" maxlength="2048" :disabled="!settings.canStoreCredentials || draft.clearApiKey" />
                <el-checkbox v-if="draft.credential.configured" v-model="draft.clearApiKey" @change="draft.apiKey = ''">
                    {{ $t('sysAI.clearKey') }}
                </el-checkbox>
            </el-form-item>
            <el-form-item :label="$t('sysAI.enabled')">
                <el-switch v-model="draft.enabled" />
            </el-form-item>

            <div class="model-toolbar">
                <strong>{{ $t('sysAI.modelList') }}</strong>
                <el-input v-if="models.length > 3 || search" v-model="search" size="small" clearable
                    :placeholder="$t('sysAI.search')" @input="page = 1" />
                <el-button type="primary" text size="small" :disabled="!remaining" @click="addModel">
                    <font-awesome-icon icon="plus" />{{ $t('sysAI.addModel') }}
                </el-button>
                <el-button type="primary" text size="small" :disabled="!remaining || draft.clearApiKey"
                    :loading="fetching" @click="fetchModels">
                    <font-awesome-icon v-if="!fetching" icon="download" />{{ $t('sysAI.fetch') }}
                </el-button>
            </div>
            <el-table ref="modelTable" :data="pageModels" row-key="id" class="settings-table"
                :empty-text="$t(search ? 'sysAI.noMatches' : 'sysAI.noModels')">
                <el-table-column type="expand" width="36">
                    <template #default="{ row: model }">
                        <div class="model-fields">
                            <el-form-item :label="$t('sysAI.modelName')">
                                <el-input v-model="model.model" :ref="input => modelInputs.set(model.id, input)" maxlength="200" />
                            </el-form-item>
                            <el-form-item v-if="compact" :label="$t('sysAI.vision')">
                                <el-switch v-model="model.vision" />
                            </el-form-item>
                            <div class="pair">
                                <el-form-item>
                                    <template #label>{{ $t('sysAI.jsonMode') }}
                                        <el-tooltip placement="top">
                                            <template #content>
                                                <ul class="tooltip-help-list"><li v-for="point in $t('sysAI.jsonModeHint').split('\n')" :key="point">{{ point }}</li></ul>
                                            </template>
                                            <font-awesome-icon icon="question-circle" />
                                        </el-tooltip>
                                    </template>
                                    <el-select v-model="model.structuredOutput">
                                        <el-option value="none" :label="$t('sysAI.promptOnly')" />
                                        <el-option value="json" :label="$t('sysAI.nativeJsonObject')" />
                                    </el-select>
                                </el-form-item>
                                <el-form-item :label="$t('sysAI.outputTokens')">
                                    <el-input-number v-model="model.maxOutputTokens" :min="64" :max="2048" :step="64" />
                                </el-form-item>
                            </div>
                        </div>
                    </template>
                </el-table-column>
                <el-table-column prop="model" :label="$t('sysAI.modelName')" min-width="80" show-overflow-tooltip />
                <el-table-column v-if="!compact" align="center" :label="$t('sysAI.visionColumn')" width="84">
                    <template #default="{ row }">
                        <el-switch v-model="row.vision" size="small" :aria-label="$t('sysAI.vision')" />
                    </template>
                </el-table-column>
                <el-table-column align="center" :label="$t('sysSecurity.operation')" width="90">
                    <template #default="{ row }">
                        <el-tooltip :content="$t('sysAI.test')" placement="top">
                            <el-button size="small" plain circle :aria-label="$t('sysAI.test')" :loading="testing === row.id"
                                :disabled="draft.clearApiKey || !draft.enabled" @click="test(row)">
                                <font-awesome-icon v-if="testing !== row.id" icon="link" />
                            </el-button>
                        </el-tooltip>
                        <el-tooltip :content="$t('sysAI.remove')" placement="top">
                            <el-button size="small" plain circle type="danger" :aria-label="$t('sysAI.remove')" @click="removeModel(row)">
                                <font-awesome-icon icon="trash-alt" />
                            </el-button>
                        </el-tooltip>
                    </template>
                </el-table-column>
            </el-table>
            <el-pagination v-model:current-page="page" :total="filtered.length" :page-size="pageSize"
                layout="prev, pager, next" :pager-count="5" hide-on-single-page size="small" />
            <div v-if="!remaining" class="limit">{{ $t('sysAI.limit', { count: settings.limits.models }) }}</div>
        </el-form>
        <template #footer>
            <div v-if="catalog" class="actions">
                <span>{{ $t('sysAI.selection', { count: selected.length, left: remaining - selected.length }) }}</span>
                <el-button class="cancel" @click="catalog = null">{{ $t('sysAI.cancel') }}</el-button>
                <el-button type="primary" :disabled="!selected.length" @click="addSelected">{{ $t('sysAI.addModel') }}</el-button>
            </div>
            <div v-else class="actions">
                <el-popconfirm v-if="provider" :title="$t('sysAI.removeProviderConfirm')" :width="240"
                    :confirm-button-text="$t('sysAI.remove')" :cancel-button-text="$t('sysAI.cancel')" @confirm="removeProvider">
                    <template #reference>
                        <el-button type="danger" plain circle :aria-label="$t('sysAI.remove')" :disabled="busy">
                            <font-awesome-icon icon="trash-alt" />
                        </el-button>
                    </template>
                </el-popconfirm>
                <el-button class="cancel" @click="visible = false">{{ $t('sysAI.cancel') }}</el-button>
                <el-button type="primary" :disabled="busy" @click="confirm">{{ $t('sysAI.confirm') }}</el-button>
            </div>
        </template>
    </el-dialog>
</template>

<script>
import { useMediaQuery } from '@vueuse/core';
import { apiJSON, aiErrorText } from '@/utils/aiTags';
import { newId, testConnection } from './aiProvider';
import AIModelPicker from './AIModelPicker.vue';

export default {
    components: { AIModelPicker },
    props: {
        provider: Object,
        settings: { type: Object, required: true }
    },
    emits: ['apply', 'remove', 'close'],
    setup() {
        return { compact: useMediaQuery('(max-width: 520px)') };
    },
    data() {
        const draft = this.provider ? { ...this.provider } : {
            id: newId('provider_'), name: '', protocol: 'openai-compatible', baseUrl: '',
            enabled: true, credential: { source: 'stored', configured: false }
        };
        const models = this.settings.models.filter(model => model.providerId === draft.id).map(model => ({ ...model }));
        return {
            visible: true, draft, models, search: '', catalog: null, selected: [], testing: '', fetching: false,
            page: 1, pageSize: 8, controller: new AbortController(), modelInputs: new Map()
        };
    },
    computed: {
        title() {
            if (this.catalog) return this.$t('sysAI.chooseModels');
            return this.$t(this.provider ? 'sysAI.editProvider' : 'sysAI.addProvider');
        },
        busy() { return !!this.testing || this.fetching; },
        remaining() {
            const others = this.settings.models.filter(model => model.providerId !== this.draft.id);
            return this.settings.limits.models - others.length - this.models.length;
        },
        filtered() {
            const query = this.search.trim().toLowerCase();
            return this.models.filter(model => model.model.toLowerCase().includes(query));
        },
        pageModels() {
            const offset = (this.page - 1) * this.pageSize;
            return this.filtered.slice(offset, offset + this.pageSize);
        },
        keyPlaceholder() {
            if (!this.settings.canStoreCredentials) return this.$t('sysAI.noSecret');
            return this.$t(this.draft.credential.configured && !this.draft.clearApiKey ? 'sysAI.keyUnchanged' : 'sysAI.enterKey');
        },
        rules() {
            const required = field => ({ required: true, whitespace: true, message: this.$t('sysAI.required', { field }), trigger: 'blur' });
            return {
                name: [required(this.$t('sysAI.name'))],
                baseUrl: [required('Base URL'), {
                    validator: (_rule, value, callback) => {
                        try {
                            const url = new URL(value);
                            if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) throw new Error();
                            callback();
                        } catch { callback(new Error(this.$t('sysAI.invalidURL'))); }
                    }, trigger: 'blur'
                }],
                apiKey: [{ validator: (_rule, value, callback) => {
                    if (this.draft.clearApiKey) return callback();
                    if (!this.settings.canStoreCredentials) return callback(new Error(this.$t('sysAI.credentialHint')));
                    if (!value?.trim()) {
                        if (!this.draft.credential.configured) return callback(new Error(this.$t('sysAI.enterKey')));
                        if (this.draft.baseUrl.trim().replace(/\/$/, '') !== this.provider.baseUrl) {
                            return callback(new Error(this.$t('aiErrors.PROVIDER_KEY_REQUIRED')));
                        }
                    }
                    callback();
                }, trigger: 'blur' }]
            };
        }
    },
    beforeUnmount() { this.abortRequest(); },
    methods: {
        beforeClose(done) {
            if (this.catalog) this.catalog = null;
            else done();
        },
        abortRequest() { this.controller.abort(); },
        validate() { return this.$refs.form.validate().catch(() => false); },
        showError(error) {
            if (!this.controller.signal.aborted) this.$message.error(aiErrorText(error, this.$t, this.$te));
        },
        createModel(name) {
            return {
                id: newId('model_'), providerId: this.draft.id, model: name,
                vision: true, structuredOutput: 'none', maxOutputTokens: 256
            };
        },
        async expand(model) {
            this.search = '';
            this.page = Math.floor(this.models.indexOf(model) / this.pageSize) + 1;
            await this.$nextTick();
            this.$refs.modelTable.toggleRowExpansion(model, true);
            await this.$nextTick();
            this.modelInputs.get(model.id)?.focus();
        },
        addModel() {
            const empty = this.models.find(item => !item.model.trim());
            if (empty) return this.expand(empty);
            this.models.unshift(this.createModel(''));
            this.expand(this.models[0]);
        },
        addSelected() {
            this.page = Math.floor(this.models.length / this.pageSize) + 1;
            this.models.push(...this.selected.map(name => this.createModel(name)));
            this.catalog = null;
            this.search = '';
        },
        removeModel(model) {
            this.models = this.models.filter(item => item.id !== model.id);
            if (this.page > 1 && !this.pageModels.length) this.page--;
        },
        validModel(model) {
            const name = model.model.trim();
            if (!name || this.models.some(item => item.id !== model.id && item.model.trim() === name)) {
                this.$message.warning(name ? this.$t('sysAI.duplicate') : this.$t('sysAI.required', { field: this.$t('sysAI.modelName') }));
                this.expand(model);
                return false;
            }
            return true;
        },
        async fetchModels() {
            if (!await this.validate()) return;
            this.fetching = true;
            try {
                const { models } = await apiJSON('/api/manage/ai/models', {
                    method: 'POST', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ provider: this.draft }), signal: this.controller.signal
                });
                this.selected = [];
                if (models.length) this.catalog = models;
                else this.$message.info(this.$t('sysAI.emptyCatalog'));
            } catch (error) { this.showError(error); }
            finally { this.fetching = false; }
        },
        async test(model) {
            if (!await this.validate() || !this.validModel(model)) return;
            this.testing = model.id;
            try {
                const result = await testConnection(this.draft, model, this.settings.execution, this.controller.signal);
                this.$message.success(this.$t('sysAI.testSuccess', { ms: result.elapsedMs }));
            } catch (error) { this.showError(error); }
            finally { this.testing = ''; }
        },
        async confirm() {
            if (!await this.validate() || !this.models.every(this.validModel)) return;
            this.draft.name = this.draft.name.trim();
            this.draft.baseUrl = this.draft.baseUrl.trim().replace(/\/$/, '');
            this.draft.apiKey = this.draft.apiKey?.trim() || undefined;
            if (!this.draft.clearApiKey) delete this.draft.clearApiKey;
            this.models.forEach(model => { model.model = model.model.trim(); });
            this.$emit('apply', this.draft, this.models);
            this.visible = false;
        },
        removeProvider() {
            this.$emit('remove', this.draft.id);
            this.visible = false;
        }
    }
};
</script>

<style scoped src="./settingsTable.css"></style>
<style scoped>
.provider-form { text-align: left; }
.provider-form :deep(.el-form-item__label) { display: flex; align-items: center; gap: 5px; }
.provider-form :deep(.el-form-item__error) { position: static; width: 100%; line-height: 1.5; }
.model-toolbar, .actions { display: flex; align-items: center; }
.model-toolbar { flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
.model-toolbar strong { margin-right: auto; }
.model-toolbar .el-input { flex: 1 1 120px; }
.model-toolbar .el-button { margin-left: 0; }
.model-toolbar svg { margin-right: 4px; }
.actions .cancel { margin-left: auto; }
.actions { flex-wrap: wrap; row-gap: 8px; }
.actions > span { font-size: 13px; color: var(--el-text-color-secondary); }
.model-fields { padding: 0 12px; }
.model-fields .el-input-number { max-width: 100%; }
.el-pagination { justify-content: center; margin-top: 12px; }
.pair { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(190px, 100%), 1fr)); gap: 0 12px; }
.limit { margin-top: 10px; color: var(--el-text-color-secondary); font-size: 13px; }
@media (max-width: 520px) {
    .actions > span { flex-basis: 100%; text-align: left; }
    .model-toolbar strong { flex-basis: 100%; }
    .model-toolbar .el-button { padding: 4px; }
    .model-toolbar .el-input { order: 1; flex-basis: 100%; }
}
</style>
