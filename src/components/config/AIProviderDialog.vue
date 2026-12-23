<template>
    <el-dialog v-model="visible" :title="title" class="ai-provider" width="min(600px, 90vw)"
        align-center append-to-body :close-on-click-modal="false" :before-close="beforeClose" :show-close="!saving"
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
                <el-tooltip :content="$t('sysAI.addModel')" placement="top">
                    <el-button plain circle :disabled="!remaining" :aria-label="$t('sysAI.addModel')" @click="addModel">
                        <font-awesome-icon icon="plus" />
                    </el-button>
                </el-tooltip>
                <el-tooltip :content="$t('sysAI.fetch')" placement="top">
                    <el-button plain circle :disabled="!remaining || draft.clearApiKey" :aria-label="$t('sysAI.fetch')"
                        :loading="fetching" @click="fetchModels">
                        <template #icon><font-awesome-icon icon="download" /></template>
                    </el-button>
                </el-tooltip>
            </div>
            <el-input v-if="models.length > 3 || search" v-model="search" class="model-search" clearable
                :placeholder="$t('sysAI.search')" :aria-label="$t('sysAI.search')" @input="page = 1">
                <template #prefix><font-awesome-icon icon="search" /></template>
            </el-input>
            <el-table :data="pageModels" row-key="id" class="settings-table"
                :empty-text="$t(search ? 'sysAI.noMatches' : 'sysAI.noModels')">
                <el-table-column :label="$t('sysAI.modelName')" min-width="80">
                    <template #default="{ row }">
                        <el-input v-model="row.model" :ref="'model-' + row.id" size="small" maxlength="200"
                            :aria-label="$t('sysAI.modelName')" :placeholder="$t('sysAI.modelName')" />
                    </template>
                </el-table-column>
                <el-table-column align="center" :label="$t('sysAI.visionColumn')" :width="compact ? 62 : 84">
                    <template #default="{ row }">
                        <el-switch v-model="row.vision" size="small" :aria-label="$t('sysAI.vision')" />
                    </template>
                </el-table-column>
                <el-table-column align="center" :label="$t('sysSecurity.operation')" :width="compact ? 70 : 90">
                    <template #default="{ row }">
                        <el-tooltip :content="$t('sysAI.test')" placement="top">
                            <el-button size="small" plain circle :aria-label="$t('sysAI.test')" :loading="testing === row.id"
                                :disabled="draft.clearApiKey || !draft.enabled" @click="test(row)">
                                <template #icon><font-awesome-icon icon="link" /></template>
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
                <el-button v-if="provider" type="danger" plain circle :aria-label="$t('sysAI.remove')" :disabled="busy"
                    @click="removeProvider">
                    <font-awesome-icon icon="trash-alt" />
                </el-button>
                <el-button class="cancel" :disabled="saving" @click="visible = false">{{ $t('sysAI.cancel') }}</el-button>
                <el-button type="primary" :loading="saving" :disabled="busy" @click="confirm">{{ $t('floatingSave.save') }}</el-button>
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
        saving: Boolean,
        saveProvider: { type: Function, required: true },
        settings: { type: Object, required: true }
    },
    emits: ['close'],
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
            page: 1, pageSize: 8, controller: new AbortController(), matchingIds: null
        };
    },
    watch: {
        // 只在搜索词变化时重新匹配，避免修改 ID 时当前行消失。
        search(value) {
            const query = value.trim().toLowerCase();
            this.matchingIds = query
                ? new Set(this.models.filter(item => item.model.toLowerCase().includes(query)).map(item => item.id))
                : null;
        }
    },
    computed: {
        title() {
            if (this.catalog) return this.$t('sysAI.chooseModels');
            return this.$t(this.provider ? 'sysAI.editProvider' : 'sysAI.addProvider');
        },
        busy() { return this.saving || !!this.testing || this.fetching; },
        remaining() {
            const others = this.settings.models.filter(model => model.providerId !== this.draft.id);
            return this.settings.limits.models - others.length - this.models.length;
        },
        filtered() {
            return this.matchingIds ? this.models.filter(item => this.matchingIds.has(item.id)) : this.models;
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
                    if (!value?.trim() && !this.draft.credential.configured) return callback(new Error(this.$t('sysAI.enterKey')));
                    callback();
                }, trigger: 'blur' }]
            };
        }
    },
    beforeUnmount() { this.abortRequest(); },
    methods: {
        beforeClose(done) {
            if (this.saving) return;
            if (this.catalog) this.catalog = null;
            else done();
        },
        abortRequest() { this.controller.abort(); },
        async validate() {
            if (!await this.$refs.form.validate().catch(() => false)) return false;
            if (!this.draft.credential.configured || this.draft.clearApiKey || this.draft.apiKey?.trim()) return true;
            const origin = new URL(this.draft.baseUrl).origin;
            if (origin === new URL(this.provider.baseUrl).origin || this.draft.reuseKeyFor === origin) return true;
            try {
                await this.$confirm(this.$t('sysAI.reuseKey', { origin }), this.$t('common.warning'), {
                    confirmButtonText: this.$t('sysAI.confirm'),
                    cancelButtonText: this.$t('sysAI.cancel'),
                    type: 'warning'
                });
                this.draft.reuseKeyFor = origin;
                return true;
            } catch { return false; }
        },
        showError(error) {
            if (!this.controller.signal.aborted) this.$message.error(aiErrorText(error, this.$t, this.$te));
        },
        createModel(name) {
            return {
                id: newId('model_'), providerId: this.draft.id, model: name,
                vision: true
            };
        },
        async focusModel(model) {
            this.search = '';
            this.page = Math.floor(this.models.indexOf(model) / this.pageSize) + 1;
            await this.$nextTick();
            this.$refs['model-' + model.id]?.focus();
        },
        addModel() {
            const empty = this.models.find(item => !item.model.trim());
            if (empty) return this.focusModel(empty);
            this.models.unshift(this.createModel(''));
            this.focusModel(this.models[0]);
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
                this.focusModel(model);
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
            if (await this.saveProvider(this.draft, this.models)) this.visible = false;
        },
        async removeProvider() {
            if (await this.saveProvider(null, [])) this.visible = false;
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
.model-toolbar { gap: 6px; margin-bottom: 12px; }
.model-toolbar strong { margin-right: auto; }
.model-toolbar .el-button { margin-left: 0; }
.model-search { margin-bottom: 12px; }
.actions .cancel { margin-left: auto; }
.actions { flex-wrap: wrap; row-gap: 8px; }
.actions > span { font-size: 13px; color: var(--el-text-color-secondary); }
.el-pagination { justify-content: center; margin-top: 12px; }
.limit { margin-top: 10px; color: var(--el-text-color-secondary); font-size: 13px; }
@media (max-width: 520px) {
    :global(.el-dialog.ai-provider) { --el-dialog-padding-primary: 0px; }
    .settings-table :deep(.cell) { padding: 0 4px; }
    .settings-table :deep(th .cell) { font-size: 12px; }
    .settings-table .el-button + .el-button { margin-left: 6px; }
    .actions > span { flex-basis: 100%; text-align: left; }
}
</style>
