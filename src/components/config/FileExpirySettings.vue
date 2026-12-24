<template>
    <div class="file-expiry-settings first-settings">
        <template v-if="settings.fileExpiry">
            <h3 data-setting="fileExpiry.title" class="first-title">{{ $t('fileExpiry.title') }}
                <el-tooltip placement="top">
                    <template #content>
                        <ul class="tooltip-help-list">
                            <li>{{ $t('fileExpiry.settingsTooltip') }}</li>
                            <li>{{ $t('fileExpiry.expiryAccess') }}</li>
                            <li>{{ $t('fileExpiry.disableTooltip') }}</li>
                        </ul>
                    </template>
                    <font-awesome-icon icon="question-circle" style="margin-left: 5px; cursor: pointer;"/>
                </el-tooltip>
            </h3>
            <el-form :model="settings.fileExpiry" label-width="120px">
                <el-form-item class="pair-start" :label="$t('sysOthers.enable')">
                    <el-switch v-model="settings.fileExpiry.enabled" :disabled="settings.fileExpiry.fixed"></el-switch>
                </el-form-item>
                <el-form-item data-setting="fileExpiry.allowCustom">
                    <template #label>
                        <span>{{ $t('fileExpiry.allowCustom') }}</span>
                        <el-tooltip :content="$t('fileExpiry.allowCustomTooltip')" placement="right">
                            <font-awesome-icon icon="question-circle" style="margin-left: 5px; cursor: pointer;"/>
                        </el-tooltip>
                    </template>
                    <el-switch v-model="settings.fileExpiry.allowCustom" :disabled="settings.fileExpiry.fixed"></el-switch>
                </el-form-item>
                <el-form-item class="pair-start" data-setting="fileExpiry.options">
                    <template #label>
                        <span>{{ $t('fileExpiry.options') }}</span>
                        <el-tooltip :content="$t('fileExpiry.optionsTooltip')" placement="right">
                            <font-awesome-icon icon="question-circle" style="margin-left: 5px; cursor: pointer;"/>
                        </el-tooltip>
                    </template>
                    <el-select
                        :model-value="settings.fileExpiry.options"
                        @update:model-value="handleExpireOptionsChange"
                        :disabled="settings.fileExpiry.fixed"
                        :placeholder="$t('fileExpiry.optionsPlaceholder')"
                        multiple filterable allow-create default-first-option :reserve-keyword="false"
                    >
                        <el-option v-for="option in expireOptionChoices" :key="option" :label="expireLabel(option)" :value="option"></el-option>
                    </el-select>
                </el-form-item>
                <el-form-item data-setting="fileExpiry.defaultExpire">
                    <template #label>
                        <span>{{ $t('fileExpiry.defaultExpire') }}</span>
                        <el-tooltip placement="top">
                            <template #content>
                                <ul class="tooltip-help-list">
                                    <li>{{ $t('fileExpiry.defaultExpireTooltip') }}</li>
                                    <li>{{ $t('fileExpiry.defaultExpireCustomTooltip') }}</li>
                                </ul>
                            </template>
                            <font-awesome-icon icon="question-circle" style="margin-left: 5px; cursor: pointer;"/>
                        </el-tooltip>
                    </template>
                    <el-select
                        :model-value="settings.fileExpiry.defaultExpire"
                        @update:model-value="handleDefaultExpireChange"
                        :disabled="settings.fileExpiry.fixed"
                        :placeholder="$t('fileExpiry.optionsPlaceholder')"
                        filterable allow-create default-first-option :reserve-keyword="false"
                    >
                        <el-option v-for="option in expireOptionChoices" :key="option" :label="expireLabel(option)" :value="option"></el-option>
                    </el-select>
                </el-form-item>
                <hr>
                <el-form-item data-setting="fileExpiry.cleanup">
                    <template #label>
                        <span>{{ $t('fileExpiry.cleanup') }}</span>
                        <!-- 内容较长，向上弹出，避免窄屏时超出右侧 -->
                        <el-tooltip placement="top">
                            <template #content>
                                <ul class="tooltip-help-list">
                                    <li v-for="key in cleanupMethodKeys" :key="key">{{ $t(key) }}</li>
                                    <li>{{ $t('fileExpiry.cleanupGrace', { minutes: cleanupGraceMinutes }) }}</li>
                                    <li>{{ $t('fileExpiry.pendingTooltip') }}</li>
                                    <li>{{ $t('fileExpiry.manualCleanup') }}</li>
                                </ul>
                            </template>
                            <font-awesome-icon icon="question-circle" class="expiry-cleanup-help" style="margin-left: 5px; cursor: pointer;"/>
                        </el-tooltip>
                    </template>
                    <div class="expiry-cleanup-row">
                        <span v-if="expiryPending" class="expiry-pending">{{ expiryPending.capped ? $t('fileExpiry.pendingCapped') : $t('fileExpiry.pending', { count: expiryPending.count }) }}</span>
                        <el-button :loading="cleaningExpired" @click="cleanExpiredFiles">{{ $t('fileExpiry.cleanNow') }}</el-button>
                    </div>
                </el-form-item>
            </el-form>
        </template>
        <FloatingSaveButton v-if="!embedded" :show="!loading && !!settings.fileExpiry" :loading="saving" :dirty="hasUnsavedChanges" @click="saveSettings" />
    </div>
</template>

<script>
import { requireOk, showRequestError } from '@/utils/requestError';
import fetchWithAuth from '@/utils/fetchWithAuth';
import FloatingSaveButton from '@/components/FloatingSaveButton.vue';
import unsavedSettings from '@/mixins/unsavedSettings';
import {
    CLEANUP_GRACE_MINUTES, MAX_EXPIRE_OPTIONS, cleanupMethodKeys, describeCleanupResult, formatExpireOption,
    isValidExpireOption, sortExpireOptions
} from '@/utils/fileExpiry';

// 可选有效期的候选项，管理员也可以输入其他值
const SUGGESTED_EXPIRE_OPTIONS = ['1h', '12h', '1d', '3d', '7d', '30d', '90d', '365d', 'forever'];

export default {
    props: { embedded: Boolean, initialSettings: Object },
    emits: ['state-change'],
    components: { FloatingSaveButton },
    mixins: [unsavedSettings],
    data() {
        return {
            settings: { fileExpiry: null },
            expiryPending: null,
            cleaningExpired: false,
            loading: true,
            saving: false
        };
    },
    computed: {
        editableSettings() { return this.settings.fileExpiry; },
        saveState() { return { available: !!this.settings.fileExpiry, loading: this.loading, dirty: this.hasUnsavedChanges }; },
        expireOptionChoices() {
            return sortExpireOptions([...SUGGESTED_EXPIRE_OPTIONS, ...(this.settings.fileExpiry?.options || [])]);
        },
        // 按部署平台说明清理方式；serverRuntime 只用于提示，不作为功能是否可用的判断
        cleanupMethodKeys() {
            return cleanupMethodKeys(this.$store?.getters?.userConfig?.serverRuntime);
        },
        cleanupGraceMinutes() {
            return CLEANUP_GRACE_MINUTES;
        }
    },
    watch: {
        saveState: { immediate: true, handler(state) { this.$emit('state-change', state); } },
    },
    methods: {
        expireLabel(option) {
            return formatExpireOption(option, this.$t);
        },
        handleDefaultExpireChange(value) {
            const fileExpiry = this.settings.fileExpiry;
            if (!fileExpiry.options.includes(value)) {
                this.handleExpireOptionsChange([...fileExpiry.options, value]);
            }
            if (fileExpiry.options.includes(value)) {
                fileExpiry.defaultExpire = value;
            }
        },
        handleExpireOptionsChange(values) {
            const invalid = values.find(option => !isValidExpireOption(option));
            if (invalid !== undefined) {
                this.$message.error(this.$t('fileExpiry.invalidOption', { option: invalid }));
                return;
            }
            if (values.length > MAX_EXPIRE_OPTIONS) {
                this.$message.error(this.$t('fileExpiry.tooManyOptions'));
                return;
            }
            if (values.length === 0) {
                this.$message.error(this.$t('fileExpiry.optionsRequired'));
                return;
            }
            const fileExpiry = this.settings.fileExpiry;
            fileExpiry.options = sortExpireOptions(values);
            if (!fileExpiry.options.includes(fileExpiry.defaultExpire)) {
                fileExpiry.defaultExpire = fileExpiry.options[0];
            }
        },
        async fetchExpiryPending(method = 'GET') {
            const response = await fetchWithAuth('/api/manage/expiry', { method });
            requireOk(response);
            const data = await response.json();
            this.expiryPending = { count: data.pending, capped: data.pendingCapped };
            return data;
        },
        async cleanExpiredFiles() {
            if (this.cleaningExpired) return;
            this.cleaningExpired = true;
            try {
                const data = await this.fetchExpiryPending('POST');
                const { type, message } = describeCleanupResult(data.cleanup, this.$t);
                this.$message[type](message);
            } catch (error) {
                showRequestError(this.$message, error, this.$t('fileExpiry.cleanFailed'));
            } finally {
                this.cleaningExpired = false;
            }
        },
        async saveSettings(notify = true) {
            if (this.saving || !this.settings.fileExpiry) return false;
            const submitted = JSON.parse(JSON.stringify(this.settings.fileExpiry));
            this.saving = true;
            try {
                // 保存有效期时保留最新的渠道配置
                const current = await fetchWithAuth('/api/manage/sysConfig/upload');
                requireOk(current);
                const settings = await current.json();
                const response = await fetchWithAuth('/api/manage/sysConfig/upload', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ ...settings, fileExpiry: submitted })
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
        }
    },
    async mounted() {
        try {
            let rules = this.initialSettings;
            if (rules === undefined) {
                const response = await fetchWithAuth('/api/manage/sysConfig/upload');
                rules = (await requireOk(response).json()).fileExpiry || null;
            }
            this.settings.fileExpiry = rules;
            this.markSettingsSaved();
            if (rules) this.fetchExpiryPending().catch(() => {});
        } catch (error) {
            showRequestError(this.$message, error, this.$t('fileExpiry.loadFailed'));
        } finally {
            this.loading = false;
        }
    }
};
</script>

<style scoped>
.expiry-cleanup-row {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px 12px;
}
</style>
