<template>
    <div v-loading="loading" class="ai-settings">
        <div v-if="settings" class="first-settings">
            <h3 class="first-title">{{ $t('sysAI.general') }}</h3>
            <el-form label-width="120px" :disabled="saving">
                <el-form-item :label="$t('sysAI.enable')">
                    <el-switch v-model="settings.enabled" />
                </el-form-item>
                <el-form-item class="with-actions" :label="$t('sysAI.provider')">
                    <div class="controls">
                        <el-select v-model="providerId" :placeholder="$t('sysAI.noProviders')" :disabled="!provider">
                            <el-option v-for="item in settings.providers" :key="item.id"
                                :label="item.name" :value="item.id">
                                {{ item.name }} · {{ item.enabled ? $t('sysAI.modelCount', { count: countModels(item.id) }) : $t('sysAI.disabled') }}
                            </el-option>
                        </el-select>
                        <el-tooltip :content="$t('sysAI.editProvider')" placement="top">
                            <el-button plain circle :aria-label="$t('sysAI.editProvider')"
                                :disabled="testing || !provider" @click="editProvider(provider)">
                                <font-awesome-icon icon="edit" />
                            </el-button>
                        </el-tooltip>
                        <el-tooltip :content="$t('sysAI.addProvider')" placement="top">
                            <el-button plain circle :aria-label="$t('sysAI.addProvider')"
                                :disabled="testing || settings.providers.length >= settings.limits.providers" @click="editProvider()">
                                <font-awesome-icon icon="plus" />
                            </el-button>
                        </el-tooltip>
                    </div>
                </el-form-item>
                <el-collapse>
                    <el-collapse-item :title="$t('sysAI.advanced')">
                        <div class="advanced">
                            <el-form-item :label="$t('sysAI.outputTokens')">
                                <el-input-number v-model="settings.execution.maxOutputTokens" :min="64" :max="settings.limits.maxOutputTokens" :step="64" />
                            </el-form-item>
                            <el-form-item>
                                <template #label>{{ $t('sysAI.jsonMode') }}
                                    <el-tooltip placement="top">
                                        <template #content>
                                            <ul class="tooltip-help-list"><li v-for="point in $t('sysAI.jsonModeHint').split('\n')" :key="point">{{ point }}</li></ul>
                                        </template>
                                        <font-awesome-icon icon="question-circle" class="help-icon" />
                                    </el-tooltip>
                                </template>
                                <el-select v-model="settings.execution.structuredOutput">
                                    <el-option value="none" :label="$t('sysAI.promptOnly')" />
                                    <el-option value="json" :label="$t('sysAI.nativeJsonObject')" />
                                </el-select>
                            </el-form-item>
                            <el-form-item :label="$t('sysAI.timeout')">
                                <el-input-number v-model="settings.execution.providerTimeoutMs" :min="1000" :max="20000" :step="1000" />
                            </el-form-item>
                            <el-form-item :label="$t('sysAI.batchSize')">
                                <el-input-number v-model="settings.execution.maxBatchSize" :min="1" :max="3" />
                            </el-form-item>
                            <el-form-item :label="$t('sysAI.concurrency')">
                                <el-input-number v-model="settings.execution.concurrency" :min="1" :max="2" />
                            </el-form-item>
                        </div>
                    </el-collapse-item>
                </el-collapse>
            </el-form>

            <h3 class="first-title">{{ $t('sysAI.tagging') }}</h3>
            <el-form label-width="120px" :disabled="saving">
                <el-form-item :label="$t('sysAI.enableTagging')">
                    <el-switch v-model="tagging.enabled" />
                </el-form-item>
                <el-form-item class="with-actions">
                    <template #label>
                        {{ $t('sysAI.models') }}
                        <el-tooltip placement="top">
                            <template #content>
                                <ul class="tooltip-help-list"><li v-for="point in $t('sysAI.visionHint').split('\n')" :key="point">{{ point }}</li></ul>
                            </template>
                            <font-awesome-icon icon="question-circle" class="help-icon" />
                        </el-tooltip>
                    </template>
                    <div class="controls">
                        <el-select v-model="tagging.modelId" filterable clearable :value-on-clear="''"
                            :disabled="testing" :placeholder="$t('sysAI.chooseModel')" :no-data-text="$t('sysAI.noVision')">
                            <el-option-group v-for="group in groups" :key="group.id" :label="group.name">
                                <el-option v-for="model in group.models" :key="model.id" :value="model.id"
                                    :label="group.name + ' · ' + model.model">{{ model.model }}</el-option>
                            </el-option-group>
                        </el-select>
                        <el-tooltip :content="$t('sysAI.test')" placement="top">
                            <el-button plain circle :aria-label="$t('sysAI.test')"
                                :disabled="!tagging.modelId" :loading="testing" @click="testModel">
                                <template #icon><font-awesome-icon icon="link" /></template>
                            </el-button>
                        </el-tooltip>
                    </div>
                </el-form-item>
                <el-form-item>
                    <template #label>{{ $t('sysAI.autoTagOnUpload') }}
                        <el-tooltip placement="top">
                            <template #content>
                                <ul class="tooltip-help-list"><li v-for="point in $t('sysAI.autoTagOnUploadHint').split('\n')" :key="point">{{ point }}</li></ul>
                            </template>
                            <font-awesome-icon icon="question-circle" class="help-icon" />
                        </el-tooltip>
                    </template>
                    <el-switch v-model="tagging.autoTagOnUpload" :disabled="!tagging.enabled" />
                </el-form-item>
                <el-form-item :label="$t('sysAI.language')">
                    <el-select v-model="tagging.language">
                        <el-option label="简体中文" value="zh-CN" />
                        <el-option label="English" value="en" />
                    </el-select>
                </el-form-item>
                <el-form-item>
                    <template #label>{{ $t('sysAI.maxTags') }}
                        <el-tooltip :content="$t('sysAI.maxTagsHint')" placement="top">
                            <font-awesome-icon icon="question-circle" class="help-icon" />
                        </el-tooltip>
                    </template>
                    <el-input-number v-model="tagging.maxTags" :min="1" :max="10" />
                </el-form-item>
                <el-form-item>
                    <template #label>{{ $t('sysAI.vocabulary') }}
                        <el-tooltip :content="$t('sysAI.vocabularyHint')" placement="top">
                            <font-awesome-icon icon="question-circle" class="help-icon" />
                        </el-tooltip>
                    </template>
                    <el-input v-model="vocabulary" type="textarea" :autosize="{ minRows: 1, maxRows: 5 }" />
                </el-form-item>
                <el-collapse>
                    <el-collapse-item>
                        <template #title>
                            {{ $t('sysAI.tagPrompt') }}
                            <el-tooltip placement="top">
                                <template #content>{{ $t('sysAI.promptHint') }} <code v-pre>{language} {maxTags} {preferredTags}</code></template>
                                <font-awesome-icon icon="question-circle" class="help-icon" @click.stop />
                            </el-tooltip>
                        </template>
                        <div class="prompt">
                            <el-input v-model="prompt" type="textarea" :rows="7" maxlength="8000" show-word-limit :aria-label="$t('sysAI.tagPrompt')" />
                            <el-tooltip :content="$t('sysAI.resetPrompt')" placement="top">
                                <el-button plain circle :aria-label="$t('sysAI.resetPrompt')" :disabled="prompt === defaultPrompt"
                                    @click="prompt = defaultPrompt">
                                    <font-awesome-icon icon="redo" flip="horizontal" />
                                </el-button>
                            </el-tooltip>
                        </div>
                    </el-collapse-item>
                </el-collapse>
            </el-form>
            <FloatingSaveButton :show="!dialogOpen" :loading="saving" :dirty="hasUnsavedChanges" @click="save" />
        </div>
        <el-alert v-else-if="loadError" :title="loadError" type="error" :closable="false" />
        <AIProviderDialog v-if="dialogOpen" :provider="editing" :settings="settings" :saving="saving"
            :save-provider="saveProvider" @close="dialogOpen = false" />
    </div>
</template>

<script>
import AIProviderDialog from './AIProviderDialog.vue';
import { testConnection } from './aiProvider';
import FloatingSaveButton from '@/components/FloatingSaveButton.vue';
import { apiJSON, aiErrorText } from '@/utils/aiTags';
import unsavedSettings from '@/mixins/unsavedSettings';
const PROMPT_ID = 'builtin.image-tags.v1';

export default {
    mixins: [unsavedSettings],
    name: 'SysCogAI',
    components: { FloatingSaveButton, AIProviderDialog },
    data() {
        return {
            settings: null, loading: true, saving: false, testing: false, loadError: '',
            prompt: '', defaultPrompt: '', vocabulary: '', providerId: '', editing: null, dialogOpen: false
        };
    },
    computed: {
        editableSettings() { return this.settings ? this.payload() : null; },
        tagging() { return this.settings.capabilities['image.tags']; },
        provider() { return this.settings.providers.find(item => item.id === this.providerId); },
        groups() {
            return this.settings.providers
                .filter(provider => provider.enabled && !provider.clearApiKey && (provider.apiKey || provider.credential.configured))
                .map(({ id, name }) => ({
                    id, name, models: this.settings.models.filter(model => model.providerId === id && model.vision)
                }))
                .filter(group => group.models.length);
        }
    },
    async mounted() {
        try { this.setConfig(await apiJSON('/api/manage/sysConfig/ai')); }
        catch (error) { this.loadError = this.errorText(error); }
        finally { this.loading = false; }
    },
    methods: {
        errorText(error) { return aiErrorText(error, this.$t, this.$te); },
        setConfig(config) {
            config.limits ??= { providers: 8, models: 16 };
            if (!config.providers.some(item => item.id === this.providerId)) {
                const selected = config.models.find(model => model.id === config.capabilities['image.tags'].modelId);
                this.providerId = selected?.providerId || config.providers[0]?.id || '';
            }
            this.defaultPrompt = config.defaults.tagPrompt;
            this.prompt = config.promptOverrides[PROMPT_ID]?.template || this.defaultPrompt;
            this.vocabulary = config.capabilities['image.tags'].preferredTags.join(', ');
            config.capabilities['image.tags'].autoTagOnUpload = config.capabilities['image.tags'].autoTagOnUpload === true;
            this.settings = config;
            this.markSettingsSaved();
        },
        payload() {
            const { revision, enabled, providers, models, execution, capabilities } = this.settings;
            const preferredTags = this.vocabulary.split(/[,，\n]/).map(tag => tag.trim()).filter(Boolean);
            return {
                revision, enabled, providers, models, execution,
                capabilities: { ...capabilities, 'image.tags': { ...capabilities['image.tags'], preferredTags } },
                promptOverrides: this.prompt === this.defaultPrompt ? {} : { [PROMPT_ID]: { template: this.prompt } }
            };
        },

        countModels(id) {
            return this.settings.models.filter(model => model.providerId === id).length;
        },
        editProvider(provider = null) {
            this.editing = provider;
            this.dialogOpen = true;
        },
        async saveProvider(provider, models) {
            if (this.saving) return false;
            // 接口保存整份配置，弹窗只提交当前供应商，外层尚未保存的修改留在页面上。
            const config = JSON.parse(this.savedSettingsSnapshot);
            const providerId = provider?.id ?? this.editing.id;
            const index = config.providers.findIndex(item => item.id === providerId);
            if (!provider) config.providers.splice(index, 1);
            else if (index < 0) config.providers.push(provider);
            else config.providers[index] = provider;

            const updates = new Map(models.map(item => [item.id, item]));
            const kept = config.models.filter(item => item.providerId !== providerId || updates.has(item.id));
            config.models = kept.map(item => {
                const updated = updates.get(item.id);
                updates.delete(item.id);
                return updated || item;
            });
            config.models.push(...updates.values());

            const tagging = config.capabilities['image.tags'];
            const selected = this.settings.models.find(model => model.id === tagging.modelId);
            const losesModel = selected?.providerId === providerId &&
                (!provider?.enabled || provider.clearApiKey || !models.some(model => model.id === selected.id && model.vision));
            const disableTagging = losesModel && config.enabled && tagging.enabled;
            if (!provider || disableTagging) {
                const message = provider ? 'disableTaggingConfirm'
                    : disableTagging ? 'removeActiveProviderConfirm' : 'removeProviderConfirm';
                try {
                    await this.$confirm(this.$t('sysAI.' + message), this.$t('common.warning'), {
                        confirmButtonText: this.$t(provider ? 'floatingSave.save' : 'sysAI.remove'),
                        cancelButtonText: this.$t('sysAI.cancel'),
                        type: 'warning'
                    });
                } catch { return false; }
            }
            if (losesModel) tagging.modelId = '';
            if (disableTagging) tagging.enabled = false;

            const saved = await this.persist(config);
            if (!saved) return false;
            const { revision, providers, models: savedModels } = saved;
            Object.assign(this.settings, { revision, providers, models: savedModels });
            this.providerId = provider?.id ?? providers[0]?.id ?? '';
            this.markSettingsSaved({ ...config, revision, providers, models: savedModels });
            if (disableTagging && this.tagging.modelId === selected.id) {
                this.tagging.enabled = false;
                this.tagging.modelId = '';
            }
            if (this.tagging.modelId && !this.groups.some(group => group.models.some(item => item.id === this.tagging.modelId))) {
                this.tagging.modelId = '';
                this.$message.warning(this.$t('sysAI.modelRemoved'));
            }
            this.$message.success(this.$t(provider ? 'sysAI.providerSaved' : 'sysAI.providerRemoved'));
            return true;
        },
        async persist(config) {
            this.saving = true;
            try {
                return await apiJSON('/api/manage/sysConfig/ai', {
                    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(config)
                });
            } catch (error) {
                this.$message.error(error.code === 'INPUT_TOO_LARGE' ? this.$t('sysAI.tooLarge') : this.errorText(error));
            } finally { this.saving = false; }
        },
        async save() {
            if (this.saving) return;
            if (!this.hasUnsavedChanges) {
                this.$message.info(this.$t('sysAI.noChanges'));
                return;
            }
            if (this.settings.enabled && this.tagging.enabled && !this.tagging.modelId) {
                this.$message.warning(this.$t('sysAI.chooseModel'));
                return;
            }
            const saved = await this.persist(this.payload());
            if (saved) {
                this.setConfig(saved);
                this.$message.success(this.$t('sysAI.saved'));
            }
        },

        async testModel() {
            const model = this.settings.models.find(item => item.id === this.tagging.modelId);
            const provider = this.settings.providers.find(item => item.id === model?.providerId);
            if (!provider || this.testing) return;
            this.testing = true;
            try {
                const result = await testConnection(provider, model, this.settings.execution);
                this.$message.success(this.$t('sysAI.testSuccess', { ms: result.elapsedMs }));
            } catch (error) { this.$message.error(this.errorText(error)); }
            finally { this.testing = false; }
        }
    }
};
</script>

<style scoped src="./settingsForm.css"></style>
<style scoped>
.ai-settings { min-height: 500px; }
.help-icon { margin-left: 5px; }
.controls { display: flex; align-items: center; gap: 4px; width: 100%; }
.controls .el-select { flex: 1; min-width: 0; margin-right: 4px; }
@media (min-width: 769px) {
    .first-settings .with-actions :deep(.el-form-item__content) { max-width: 476px; }
    .controls .el-select { max-width: 400px; }
}
.controls .el-button + .el-button { margin-left: 0; }
.el-collapse {
    --el-collapse-header-bg-color: transparent;
    --el-collapse-content-bg-color: transparent;
    --el-collapse-header-font-size: 14px;
    border-bottom: 0;
}
.el-collapse :deep(.el-collapse-item__header),
.el-collapse :deep(.el-collapse-item__wrap) { border-bottom: 0; }
.el-collapse :deep(.el-collapse-item__content) { padding: 8px 0 0; }
.prompt { display: flex; align-items: flex-start; gap: 8px; max-width: 800px; }
.prompt .el-textarea { min-width: 0; }
</style>
