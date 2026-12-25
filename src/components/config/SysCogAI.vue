<template>
    <div class="ai-settings">
        <div v-if="loading || settings" class="first-settings">
            <h3 data-setting="sysAI.general" class="first-title">{{ $t('sysAI.general') }}</h3>
            <el-form label-width="120px" :disabled="saving">
                <el-form-item data-setting="sysAI.enable" :label="$t('sysAI.enable')">
                    <el-switch :model-value="settings?.enabled" @change="settings.enabled = $event" />
                </el-form-item>
                <hr>
                <div class="provider-section" data-setting="sysAI.providers">
                    <div class="provider-toolbar">
                        <span>{{ $t('sysAI.providers') }}</span>
                        <el-button type="primary" plain :disabled="loading || busy || settings.providers.length >= settings.limits.providers"
                            :aria-label="$t('sysAI.addProvider')" @click="editProvider()">
                            <font-awesome-icon icon="plus" />{{ $t('common.add') }}
                        </el-button>
                    </div>
                    <div v-if="loading || settings?.providers.length" class="provider-grid">
                        <div v-if="loading" class="settings-skeleton card-placeholder" aria-hidden="true"></div>
                        <article v-else v-for="item in settings.providers" :key="item.id" class="provider-card settings-card"
                            :class="{ disabled: !item.enabled }" @click="editProvider(item)">
                            <div class="card-header">
                                <span class="card-name" :title="item.name">{{ item.name }}</span>
                                <el-switch :model-value="item.enabled" size="small" :disabled="busy" @click.stop
                                    :aria-label="$t('sysAI.enabled') + ' · ' + item.name"
                                    @change="toggleProvider(item, $event)" />
                                <span class="provider-protocol">{{ providerProtocols[item.protocol] }}</span>
                            </div>
                            <div class="card-body">
                                <div class="card-info">
                                    <div class="info-item">
                                        <font-awesome-icon icon="link" class="info-icon" />
                                        <span class="info-text" :title="providerHost(item)">{{ providerHost(item) }}</span>
                                    </div>
                                    <div class="info-item">
                                        <font-awesome-icon icon="robot" class="info-icon" />
                                        <span class="info-text">{{ $t('sysAI.modelCount', { count: countModels(item.id) }) }}</span>
                                    </div>
                                </div>
                            </div>
                            <div class="card-actions" @click.stop>
                                <el-button text type="primary" size="small" :disabled="busy"
                                    :aria-label="$t('sysAI.editProvider') + ' · ' + item.name" @click="editProvider(item)">
                                    <font-awesome-icon icon="edit" />{{ $t('common.edit') }}
                                </el-button>
                                <el-button text type="danger" size="small" :disabled="busy"
                                    :aria-label="$t('sysAI.remove') + ' · ' + item.name" @click="saveProvider(null, [], item.id)">
                                    <font-awesome-icon icon="trash-alt" />{{ $t('common.delete') }}
                                </el-button>
                            </div>
                        </article>
                    </div>
                </div>
                <el-form-item data-setting="sysAI.defaultModel" :label="$t('sysAI.defaultModel')">
                    <AIModelSelect :model-value="settings?.defaultModelId" @update:model-value="settings.defaultModelId = $event"
                        :groups="groups" :empty-text="$t('sysAI.addModelsFirst')"
                        :busy="busy" :testing="testing === 'default'" :testable="!!defaultModel"
                        @test="testModel('default', defaultModel)" />
                </el-form-item>
                <el-collapse v-model="expanded">
                    <el-collapse-item name="sysAI.advanced" data-setting="sysAI.advanced" :title="$t('sysAI.advanced')">
                        <div v-if="settings" class="settings-grid">
                            <el-form-item class="pair-start" data-setting="sysAI.outputTokens" :label="$t('sysAI.outputTokens')">
                                <el-input-number v-model="settings.execution.maxOutputTokens" :min="64" :max="settings.limits.maxOutputTokens" :step="64" />
                            </el-form-item>
                            <el-form-item data-setting="sysAI.jsonMode">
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
                            <el-form-item data-setting="sysAI.timeout" :label="$t('sysAI.timeout')">
                                <el-input-number v-model="settings.execution.providerTimeoutMs" :min="1000" :max="20000" :step="1000" />
                            </el-form-item>
                            <hr>
                            <el-form-item class="pair-start" data-setting="sysAI.batchSize" :label="$t('sysAI.batchSize')">
                                <el-input-number v-model="settings.execution.maxBatchSize" :min="1" :max="3" />
                            </el-form-item>
                            <el-form-item data-setting="sysAI.concurrency" :label="$t('sysAI.concurrency')">
                                <el-input-number v-model="settings.execution.concurrency" :min="1" :max="2" />
                            </el-form-item>
                        </div>
                    </el-collapse-item>
                </el-collapse>
            </el-form>

            <template v-for="feature in features" :key="feature.key">
                <h3 class="first-title">{{ $t(feature.title) }}</h3>
                <el-form label-width="120px" :disabled="saving">
                    <el-form-item :data-setting="feature.title">
                        <template #label>
                            {{ $t(feature.enable) }}
                            <el-tooltip v-if="feature.hint" placement="top">
                                <template #content>
                                    <ul class="tooltip-help-list">
                                        <li v-for="point in $t(feature.hint).split('\n')" :key="point">{{ point }}</li>
                                    </ul>
                                </template>
                                <font-awesome-icon icon="question-circle" class="help-icon" />
                            </el-tooltip>
                        </template>
                        <el-switch v-model="feature.options.enabled" />
                    </el-form-item>
                    <template v-if="feature.options.enabled">
                        <el-form-item v-if="feature.auto" :data-setting="'sysAI.' + feature.auto">
                            <template #label>{{ $t('sysAI.' + feature.auto) }}
                                <el-tooltip placement="top">
                                    <template #content>
                                        <ul class="tooltip-help-list"><li v-for="point in $t('sysAI.' + feature.auto + 'Hint').split('\n')" :key="point">{{ point }}</li></ul>
                                    </template>
                                    <font-awesome-icon icon="question-circle" class="help-icon" />
                                </el-tooltip>
                            </template>
                            <el-switch v-model="feature.options[feature.auto]" />
                        </el-form-item>
                        <el-form-item :data-setting="feature.key">
                            <template #label>
                                {{ $t('sysAI.models') }}
                                <el-tooltip placement="top">
                                    <template #content>
                                        <ul class="tooltip-help-list"><li v-for="point in $t('sysAI.visionHint').split('\n')" :key="point">{{ point }}</li></ul>
                                    </template>
                                    <font-awesome-icon icon="question-circle" class="help-icon" />
                                </el-tooltip>
                            </template>
                            <AIModelSelect v-model="feature.options.modelId" :groups="visionGroups" :follow-label="followLabel"
                                :empty-text="$t('sysAI.noVision')" :busy="busy" :testing="testing === feature.key"
                                :testable="!!feature.model" @test="testModel(feature.key, feature.model)" />
                            <div v-if="!feature.model" class="model-warning">
                                {{ feature.warning }}
                            </div>
                        </el-form-item>
                        <el-form-item class="pair-start" v-if="feature.language" :data-setting="feature.language" :label="$t(feature.language)">
                            <el-select v-model="feature.options.language">
                                <el-option label="简体中文" value="zh-CN" />
                                <el-option label="English" value="en" />
                            </el-select>
                        </el-form-item>
                        <el-form-item data-setting="sysAI.maxDescriptionLength" v-if="feature.key === 'image.description'">
                            <template #label>{{ $t('sysAI.maxDescriptionLength') }}
                                <el-tooltip placement="top">
                                    <template #content>
                                        <ul class="tooltip-help-list">
                                            <li v-for="point in $t('sysAI.descriptionLimitHint', settings.limits.descriptionLength).split('\n')" :key="point">{{ point }}</li>
                                        </ul>
                                    </template>
                                    <font-awesome-icon icon="question-circle" class="help-icon" />
                                </el-tooltip>
                            </template>
                            <el-input-number v-model="feature.options.maxLength"
                                :min="settings.limits.descriptionLength.min" :max="settings.limits.descriptionLength.max" />
                        </el-form-item>
                        <el-form-item data-setting="sysAI.maxTags" v-if="feature.key === 'image.tags'">
                            <template #label>{{ $t('sysAI.maxTags') }}
                                <el-tooltip :content="$t('sysAI.maxTagsHint')" placement="top">
                                    <font-awesome-icon icon="question-circle" class="help-icon" />
                                </el-tooltip>
                            </template>
                            <el-input-number v-model="feature.options.maxTags" :min="1" :max="10" />
                        </el-form-item>
                        <el-form-item data-setting="sysAI.vocabulary" v-if="feature.key === 'image.tags'">
                            <template #label>{{ $t('sysAI.vocabulary') }}
                                <el-tooltip :content="$t('sysAI.vocabularyHint')" placement="top">
                                    <font-awesome-icon icon="question-circle" class="help-icon" />
                                </el-tooltip>
                            </template>
                            <el-input v-model="vocabulary" type="textarea" :autosize="{ minRows: 1, maxRows: 5 }" />
                        </el-form-item>
                        <el-collapse v-model="expanded">
                            <el-collapse-item :name="feature.promptTitle" :data-setting="feature.promptTitle">
                                <template #title>
                                    {{ $t(feature.promptTitle) }}
                                    <el-tooltip v-if="feature.variables" placement="top">
                                        <template #content>{{ $t('sysAI.promptHint') }} <code>{{ feature.variables }}</code></template>
                                        <font-awesome-icon icon="question-circle" class="help-icon" @click.stop />
                                    </el-tooltip>
                                </template>
                                <div class="prompt">
                                    <el-input v-model="prompts[feature.key]" type="textarea" :rows="7" maxlength="8000" show-word-limit :aria-label="$t(feature.promptTitle)" />
                                    <el-tooltip :content="$t('sysAI.resetPrompt')" placement="top">
                                        <el-button plain circle :aria-label="$t('sysAI.resetPrompt')" :disabled="prompts[feature.key] === feature.defaultPrompt"
                                            @click="prompts[feature.key] = feature.defaultPrompt">
                                            <font-awesome-icon icon="redo" flip="horizontal" />
                                        </el-button>
                                    </el-tooltip>
                                </div>
                            </el-collapse-item>
                        </el-collapse>
                    </template>
                </el-form>
            </template>
        </div>
        <FloatingSaveButton :show="!!settings && !dialogOpen" :loading="saving" :dirty="hasUnsavedChanges" @click="save" />
        <AIProviderDialog v-if="dialogOpen" :provider="editing" :settings="settings" :saving="saving"
            :save-provider="saveProvider" @close="dialogOpen = false" />
    </div>
</template>

<script>
import AIProviderDialog from './AIProviderDialog.vue';
import AIModelSelect from './AIModelSelect.vue';
import { applyProviderImpact, providerImpact, providerProtocols, testConnection } from './aiProvider';
import FloatingSaveButton from '@/components/FloatingSaveButton.vue';
import { apiJSON, aiErrorText } from '@/utils/ai';
import settingsLoader from '@/mixins/settingsLoader';
import unsavedSettings from '@/mixins/unsavedSettings';
import { imageFeatures } from './settingsOptions';

export default {
    mixins: [settingsLoader, unsavedSettings],
    name: 'SysCogAI',
    components: { FloatingSaveButton, AIProviderDialog, AIModelSelect },
    data() {
        return {
            settings: null, saving: false, testing: '',
            expanded: [], prompts: {}, vocabulary: '', providerProtocols, editing: null, dialogOpen: false
        };
    },
    computed: {
        editableSettings() { return this.settings ? this.payload() : null; },
        busy() { return this.saving || !!this.testing; },
        groups() {
            if (!this.settings) return [];
            return this.settings.providers
                .filter(provider => provider.enabled && !provider.clearApiKey && (provider.apiKey || provider.credential.configured))
                .map(({ id, name }) => ({
                    id, name, models: this.settings.models.filter(model => model.providerId === id)
                }))
                .filter(group => group.models.length);
        },
        visionGroups() {
            return this.groups.map(group => ({ ...group, models: group.models.filter(model => model.vision) }))
                .filter(group => group.models.length);
        },
        defaultModel() {
            return this.settings?.models.find(model => model.id === this.settings.defaultModelId);
        },
        features() {
            if (!this.settings?.enabled) return [];
            const visionModels = this.visionGroups.flatMap(group => group.models);
            return imageFeatures.map(feature => {
                const options = this.settings.capabilities[feature.key];
                const model = visionModels.find(item => item.id === (options.modelId || this.settings.defaultModelId));
                const defaultUnsupported = !options.modelId && this.defaultModel && !this.defaultModel.vision;
                const warning = defaultUnsupported ? 'sysAI.defaultNoVision' : visionModels.length ? 'sysAI.chooseFeatureModel' : 'sysAI.noVision';
                return { ...feature, options, model, defaultPrompt: this.settings.defaults.prompts[options.promptId],
                    warning: this.$t(warning, { feature: this.$t(feature.title) }) };
            });
        },
        followLabel() {
            const label = this.$t('sysAI.followDefault');
            const provider = this.groups.find(group => group.id === this.defaultModel?.providerId);
            return provider ? `${label} · ${provider.name} · ${this.defaultModel.model}` : label;
        }
    },
    async mounted() {
        const { signal } = this.settingsRequest;
        try {
            this.setConfig(await apiJSON('/api/manage/sysConfig/ai', { signal }));
        } catch (error) {
            if (!signal.aborted) this.loadError = this.errorText(error);
        } finally {
            this.loading = false;
        }
    },
    methods: {
        async revealSetting({ expand }) {
            if (!expand || !this.settings || this.expanded.includes(expand)) return;
            this.expanded.push(expand);
            await this.$nextTick();
            // Element Plus 在下一帧才开始展开，等高度稳定后再定位到具体字段。
            const wrap = this.$el.querySelector('[data-setting="' + expand + '"] .el-collapse-item__wrap');
            await new Promise(requestAnimationFrame);
            await Promise.allSettled(wrap.getAnimations().map(animation => animation.finished));
        },
        errorText(error) { return aiErrorText(error, this.$t, this.$te); },
        setConfig(config) {
            config.limits ??= { providers: 8, models: 16 };
            config.defaultModelId ??= '';
            this.prompts = {};
            for (const [key, { promptId }] of Object.entries(config.capabilities)) {
                this.prompts[key] = config.promptOverrides[promptId]?.template ?? config.defaults.prompts?.[promptId];
            }
            this.vocabulary = config.capabilities['image.tags'].preferredTags.join(', ');
            config.capabilities['image.tags'].autoTagOnUpload = config.capabilities['image.tags'].autoTagOnUpload === true;
            this.settings = config;
            this.markSettingsSaved();
        },
        payload() {
            const { revision, enabled, providers, models, defaultModelId, execution, capabilities } = this.settings;
            const promptOverrides = {};
            for (const [key, { promptId }] of Object.entries(capabilities)) {
                const template = this.prompts[key];
                if (template !== this.settings.defaults.prompts?.[promptId]) promptOverrides[promptId] = { template };
            }
            const preferredTags = this.vocabulary.split(/[,，\n]/).map(tag => tag.trim()).filter(Boolean);
            return {
                revision, enabled, providers, models, defaultModelId, execution,
                capabilities: { ...capabilities, 'image.tags': { ...capabilities['image.tags'], preferredTags } },
                promptOverrides
            };
        },

        countModels(id) {
            return this.settings.models.filter(model => model.providerId === id).length;
        },
        providerHost(provider) {
            return new URL(provider.baseUrl).host;
        },
        editProvider(provider = null) {
            if (this.busy) return;
            this.editing = provider;
            this.dialogOpen = true;
        },
        toggleProvider(provider, enabled) {
            const models = this.settings.models.filter(model => model.providerId === provider.id);
            return this.saveProvider({ ...provider, enabled }, models);
        },
        async saveProvider(provider, models, providerId = provider?.id ?? this.editing.id) {
            if (this.saving) return false;
            // 接口保存整份配置，弹窗只提交当前供应商，外层尚未保存的修改留在页面上。
            const config = JSON.parse(this.savedSettingsSnapshot);
            const index = config.providers.findIndex(item => item.id === providerId);
            const available = provider?.enabled && !provider.clearApiKey ? models : [];
            const savedImpact = providerImpact(config, providerId, available);
            const draftImpact = providerImpact(this.settings, providerId, available);
            const clearDefault = savedImpact.clearDefault || draftImpact.clearDefault;
            const disabledFeatures = imageFeatures.filter(({ key }) =>
                (savedImpact.affected.includes(key) && config.capabilities[key].enabled) ||
                (draftImpact.affected.includes(key) && this.settings.capabilities[key].enabled)
            );
            if (!provider || clearDefault || disabledFeatures.length) {
                const message = [
                    !provider && this.$t('sysAI.removeProviderConfirm', { name: config.providers[index].name }),
                    clearDefault && this.$t('sysAI.clearDefaultNotice'),
                    ...disabledFeatures.map(feature => this.$t('sysAI.disableFeatureNotice', { feature: this.$t(feature.title) }))
                ].filter(Boolean).join(' ');
                try {
                    await this.$confirm(message, this.$t('common.warning'), {
                        confirmButtonText: this.$t(provider ? 'sysAI.confirm' : 'sysAI.remove'),
                        cancelButtonText: this.$t('sysAI.cancel'),
                        type: 'warning'
                    });
                } catch { return false; }
            }
            applyProviderImpact(config, savedImpact);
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

            const saved = await this.persist(config);
            if (!saved) return false;
            const { revision, providers, models: savedModels } = saved;
            Object.assign(this.settings, { revision, providers, models: savedModels });
            applyProviderImpact(this.settings, draftImpact);
            this.markSettingsSaved({ ...config, revision, providers, models: savedModels });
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
            const invalid = this.features.find(feature => feature.options.enabled && !feature.model);
            if (invalid) {
                this.$message.warning(invalid.warning);
                return;
            }
            const saved = await this.persist(this.payload());
            if (saved) {
                this.setConfig(saved);
                this.$message.success(this.$t('sysAI.saved'));
            }
        },

        async testModel(target, model) {
            const provider = this.settings.providers.find(item => item.id === model?.providerId);
            if (!provider || this.busy) return;
            this.testing = target;
            try {
                const result = await testConnection(provider, model, this.settings.execution);
                this.$message.success(this.$t('sysAI.testSuccess', { ms: result.elapsedMs }));
            } catch (error) { this.$message.error(this.errorText(error)); }
            finally { this.testing = ''; }
        }
    }
};
</script>

<style scoped src="./settingsCard.css"></style>
<style scoped>
.ai-settings { min-height: 500px; }
.help-icon { margin-left: 5px; }
.provider-section { text-align: left; font-size: 14px; }
.provider-toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    min-height: 32px;
    font-weight: 500;
    color: var(--el-text-color-primary);
}
.provider-toolbar svg { margin-right: 6px; }
.provider-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 240px), 1fr));
    gap: 14px;
    margin-top: 10px;
}
.provider-card { cursor: pointer; transition: border-color .2s; }
.provider-card:hover, .provider-card:has(:focus-visible) { border-color: var(--glass-border-hover); }
.provider-card .card-header {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 1px 8px;
    padding-block: 10px 12px;
}
.provider-card .card-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.provider-protocol {
    grid-column: 1 / -1;
    font-size: 12px;
    line-height: 1.4;
    color: var(--el-text-color-secondary);
}
.provider-card .card-body { min-height: 0; }
.provider-card .card-actions { cursor: default; }
@media (max-width: 400px) {
    .provider-card .card-actions { padding-inline: 8px; }
    .provider-card .card-actions .el-button + .el-button { margin-left: 0; }
}
.model-warning {
    width: 100%;
    margin-top: 6px;
    color: var(--el-color-warning);
    font-size: 13px;
    line-height: 1.5;
}
.el-collapse {
    --el-collapse-border-color: var(--el-border-color-lighter);
    --el-collapse-header-bg-color: transparent;
    --el-collapse-content-bg-color: transparent;
    --el-collapse-header-font-size: 14px;
    border-bottom: 0;
}
.el-collapse :deep(.el-collapse-item__header),
.el-collapse :deep(.el-collapse-item__wrap) { border-bottom: 0; }
.el-collapse :deep(.el-collapse-item__content) { padding: 8px 0 0; }
.prompt { display: flex; align-items: flex-start; gap: 8px; }
.prompt .el-textarea { min-width: 0; }
</style>
