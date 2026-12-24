<template>
    <div v-if="loading || settings" class="file-format-settings first-settings">
        <h3 data-setting="fileFormat.title" class="first-title">
            {{ $t('fileFormat.title') }}
            <el-tooltip placement="top">
                <template #content>
                    <ul class="tooltip-help-list">
                        <li>{{ $t('fileFormat.tooltip') }}</li>
                        <li>{{ $t('fileFormat.noExtensionTooltip') }}</li>
                    </ul>
                </template>
                <font-awesome-icon icon="question-circle" class="format-help" />
            </el-tooltip>
        </h3>
        <el-form v-if="settings" :model="settings" label-width="120px">
            <el-form-item class="pair-start" :label="$t('sysOthers.enable')">
                <el-switch v-model="settings.enabled" />
            </el-form-item>
            <el-form-item data-setting="fileFormat.mode">
                <template #label>
                    <span>{{ $t('fileFormat.mode') }}</span>
                    <el-tooltip placement="top">
                        <template #content>
                            <ul class="tooltip-help-list">
                                <li>{{ $t('fileFormat.whitelistTooltip') }}</li>
                                <li>{{ $t('fileFormat.blacklistTooltip') }}</li>
                            </ul>
                        </template>
                        <font-awesome-icon icon="question-circle" class="format-help" />
                    </el-tooltip>
                </template>
                <el-select v-model="settings.mode">
                    <el-option value="whitelist" :label="$t('fileFormat.whitelist')" />
                    <el-option value="blacklist" :label="$t('fileFormat.blacklist')" />
                </el-select>
            </el-form-item>
            <el-form-item class="setting-block" data-setting="fileFormat.groups">
                <template #label>
                    <span>{{ $t('fileFormat.groups') }}</span>
                    <el-tooltip :content="$t('fileFormat.groupsTooltip')" placement="top">
                        <font-awesome-icon icon="question-circle" class="format-help" />
                    </el-tooltip>
                </template>
                <div class="format-groups">
                    <el-button v-for="group in groupNames" :key="group" @click="addGroup(group)">
                        {{ $t(`fileFormat.${group}`) }}
                    </el-button>
                </div>
            </el-form-item>
            <el-form-item class="setting-block" data-setting="fileFormat.allowed">
                <template #label>
                    <span>{{ $t(settings.mode === 'whitelist' ? 'fileFormat.allowed' : 'fileFormat.blocked') }}</span>
                    <el-button class="format-clear-button" :disabled="settings.extensions.length === 0"
                        :aria-label="$t('fileFormat.clear')"
                        @click.stop.prevent="changeExtensions([])">
                        <font-awesome-icon icon="trash-alt" />
                    </el-button>
                </template>
                <el-select class="format-extensions" :model-value="settings.extensions" @update:model-value="changeExtensions"
                    multiple filterable allow-create default-first-option :reserve-keyword="false"
                    :placeholder="$t('fileFormat.placeholder')">
                    <el-option v-for="extension in extensionChoices" :key="extension" :label="extension" :value="extension" />
                </el-select>
            </el-form-item>
        </el-form>
    </div>
</template>

<script>
import { requireOk, showRequestError } from '@/utils/requestError';
import fetchWithAuth from '@/utils/fetchWithAuth';
import unsavedSettings from '@/mixins/unsavedSettings';
import { FORMAT_GROUPS, MAX_UPLOAD_EXTENSIONS, normalizeExtensions, isValidExtension } from '@/utils/upload/fileFormat';

export default {
    props: { initialSettings: Object },
    emits: ['state-change'],
    mixins: [unsavedSettings],
    data() {
        return { settings: null, loading: true, saving: false };
    },
    computed: {
        editableSettings() { return this.settings; },
        saveState() { return { available: !!this.settings, loading: this.loading, dirty: this.hasUnsavedChanges }; },
        groupNames() { return Object.keys(FORMAT_GROUPS); },
        extensionChoices() {
            return [...new Set([...Object.values(FORMAT_GROUPS).flat(), ...(this.settings?.extensions || [])])].sort();
        },
    },
    watch: {
        saveState: { immediate: true, handler(state) { this.$emit('state-change', state); } },
    },
    methods: {
        changeExtensions(values) {
            const extensions = normalizeExtensions(values);
            if (extensions.some(value => !isValidExtension(value))) {
                this.$message.error(this.$t('fileFormat.invalidExtension'));
                return;
            }
            if (extensions.length > MAX_UPLOAD_EXTENSIONS) {
                this.$message.error(this.$t('fileFormat.tooMany', { count: MAX_UPLOAD_EXTENSIONS }));
                return;
            }
            const added = extensions.length > this.settings.extensions.length;
            const list = this.$el.querySelector('.format-extensions .el-select__selection');
            const scrollTop = list?.scrollTop;
            this.settings.extensions = extensions;
            if (list) {
                // 删除标签后，选择框会自动聚焦到末尾的输入框，保留原来的浏览位置。
                this.$nextTick(() => {
                    list.scrollTop = added ? list.scrollHeight : scrollTop;
                });
            }
        },
        addGroup(group) {
            this.changeExtensions([...this.settings.extensions, ...FORMAT_GROUPS[group]]);
        },
        async saveSettings(notify = true) {
            if (this.saving || !this.settings) return false;
            const submitted = JSON.parse(JSON.stringify(this.settings));
            if (submitted.enabled && submitted.mode === 'whitelist' && !submitted.extensions.length) {
                this.$message.error(this.$t('fileFormat.required'));
                return false;
            }
            this.saving = true;
            try {
                const current = await fetchWithAuth('/api/manage/sysConfig/upload');
                requireOk(current);
                const settings = await current.json();
                const response = await fetchWithAuth('/api/manage/sysConfig/upload', {
                    method: 'POST', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ ...settings, fileFormat: submitted }),
                });
                requireOk(response);
                this.markSettingsSaved(submitted);
                if (notify) this.$message.success(this.$t('sysOthers.settingsSaved'));
                return true;
            } catch (error) {
                showRequestError(this.$message, error, this.$t('floatingSave.failed'));
                return false;
            } finally {
                this.saving = false;
            }
        },
    },
    async mounted() {
        try {
            let rules = this.initialSettings;
            if (rules === undefined) {
                const response = await fetchWithAuth('/api/manage/sysConfig/upload');
                rules = (await requireOk(response).json()).fileFormat || null;
            }
            this.settings = rules;
            this.markSettingsSaved();
        } catch (error) {
            showRequestError(this.$message, error, this.$t('fileFormat.loadFailed'));
        } finally {
            this.loading = false;
        }
    },
};
</script>

<style scoped>
.format-extensions :deep(.el-select__selection) {
    max-height: calc(4 * 24px + 3 * 6px);
    overflow-y: auto;
    scrollbar-width: thin !important;
    scrollbar-color: var(--el-text-color-disabled) transparent;
}
.format-groups { display: flex; flex-wrap: wrap; gap: 8px; }
.format-groups :deep(.el-button) { margin-left: 0; }
.format-clear-button.el-button {
    width: var(--el-component-size);
    padding: 0;
    background: transparent;
    border-color: transparent;
    margin-left: 8px;
}
.format-clear-button.el-button:not(.is-disabled):hover {
    border-color: var(--el-button-hover-border-color);
}
.format-help { cursor: pointer; flex-shrink: 0; }
</style>
