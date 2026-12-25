<template>
    <div class="page-settings">
        <!-- 根据category分组显示设置 -->
        <div v-for="(categoryGroup, categoryName) in groupedSettings" :key="categoryName" class="first-settings">
            <h3 class="first-title">{{ categoryName }}</h3>
            <el-form :model="settings" label-width="150px">
                <template v-for="(setting, index) in categoryGroup" :key="setting.id">
                    <hr v-if="index > 0 && groupStarts.includes(setting.id)">
                    <el-form-item
                        :data-setting="setting.id"
                        :class="{
                            'pair-start': pairs[setting.id] && pairs[setting.id] === categoryGroup[index + 1]?.id,
                            'setting-block': setting.type === 'textarea',
                            'announcement-manual-height': setting.id === 'announcement'
                                && announcementManualHeight !== null
                        }"
                        :style="setting.id === 'announcement' && announcementManualHeight !== null
                            ? { '--announcement-manual-height': `${announcementManualHeight}px` }
                            : undefined">
                        <template #label>
                            {{ localized(setting, 'label') }}
                            <el-tooltip v-if="setting.tooltip" :content="setting.id === 'assetCdn' && cdnStatusHint ? cdnStatusHint : localized(setting, 'tooltip')" placement="top" raw-content>
                                <font-awesome-icon icon="question-circle" style="margin-left: 5px; cursor: pointer;"/>
                            </el-tooltip>
                        </template>
                        <el-select v-if="setting.type === 'select'" v-model="setting.value" :disabled="setting.fixed" :placeholder="localized(setting, 'placeholder')" style="width: 100%">
                            <el-option
                                v-for="option in setting.options"
                                :key="option.value"
                                :label="localizedOption(option)"
                                :value="option.value">
                            </el-option>
                        </el-select>
                        <!-- 如果是channelName类型则使用渠道名选择器 -->
                        <el-select v-else-if="setting.type === 'channelName'" v-model="setting.value" :disabled="!currentUploadChannel || currentChannelList.length === 0" :placeholder="$t('sysPage.channelSelectPlaceholder')" clearable style="width: 100%">
                            <el-option
                                v-for="ch in currentChannelList"
                                :key="ch.name"
                                :label="ch.name"
                                :value="ch.name">
                            </el-option>
                        </el-select>
                        <!-- 如果是boolean类型则使用切换按钮 -->
                        <el-switch v-else-if="setting.type === 'boolean'" v-model="setting.value" :disabled="setting.fixed"></el-switch>
                        <!-- 如果是textarea类型则使用可拖拽文本域 -->
                        <el-input
                            v-else-if="setting.type === 'textarea'"
                            v-model="setting.value"
                            type="textarea"
                            :autosize="{ minRows: 2 }"
                            :class="{ 'announcement-auto-height': setting.id === 'announcement'
                                && announcementManualHeight === null && !announcementResizeMouseUpHandler }"
                            resize="vertical"
                            :disabled="setting.fixed"
                            :placeholder="localized(setting, 'placeholder')"
                            @mousedown="handleAnnouncementResizeStart($event, setting)">
                        </el-input>
                        <!-- 否则使用输入框 -->
                        <el-input v-else v-model="setting.value" :disabled="setting.fixed" :placeholder="localized(setting, 'placeholder')"></el-input>
                        <div v-if="setting.id === 'announcement'" class="announcement-refresh-option">
                            <el-checkbox v-model="refreshAnnouncement">
                                {{ $t('sysPage.refreshAnnouncement') }}
                            </el-checkbox>
                        </div>
                    </el-form-item>
                </template>
            </el-form>
        </div>

    
        <!-- 悬浮保存按钮 -->
        <FloatingSaveButton :show="!loading && savedSettingsSnapshot !== null" :loading="saving" :dirty="hasUnsavedChanges" @click="saveSettings" />
    </div>
</template>

<script>
import { pageSettingGroups } from './settingsOptions';
import settingsLoader from '@/mixins/settingsLoader';
import { requireOk, showRequestError } from '@/utils/requestError';
import fetchWithAuth from '@/utils/fetchWithAuth';
import axios from '@/utils/axios';
import FloatingSaveButton from '@/components/FloatingSaveButton.vue';
import unsavedSettings from '@/mixins/unsavedSettings';

export default {
mixins: [settingsLoader, unsavedSettings],
components: {
    FloatingSaveButton
},
data() {
    return {
        groupStarts: [
            'ownerName', 'wallpaperEnabled', 'urlPrefix', 'assetCdn',
            'showDirectorySuggestions', 'defaultConvertToWebp', 'loginBkImg', 'footerLink'
        ],
        // 仅在两个字段同时可见且相邻时并排，保留接口返回的顺序。
        pairs: {
            siteTitle: 'siteIcon',
            logoUrl: 'logoLink',
            bkInterval: 'bkOpacity',
            defaultUploadChannel: 'defaultChannelName',
            defaultConvertToWebp: 'defaultCustomerCompress',
            defaultCompressBar: 'defaultCompressQuality',
            loginBkImg: 'uploadBkImg',
            footerLink: 'disableFooter',
            adminLoginBkImg: 'adminBkImg'
        },
        settings: {
            config: []
        },
        saving: false,
        cdnStatus: '',
        // 即使公告内容未变化，也在本次保存时刷新公告已读状态
        refreshAnnouncement: false,
        // 公告文本域手动拖拽后的高度
        announcementManualHeight: null,
        announcementResizeMouseUpHandler: null,
        // 可用渠道列表
        availableChannels: {}
    };
},
computed: {
    cdnStatusHint() {
        const hints = {
            checking: 'sysPage.cdnChecking',
            missing_manifest: 'sysPage.cdnMissingBuild',
            unverified: 'sysPage.cdnUnverified',
            unreachable: 'sysPage.cdnUnavailable'
        };
        return hints[this.cdnStatus] ? this.$t(hints[this.cdnStatus]) : '';
    },
    editableSettings() {
        return {
            config: this.settings.config.map(({ id, value }) => ({ id, value })),
            refreshAnnouncement: this.refreshAnnouncement
        };
    },
    isEn() {
        return this.$i18n.locale === 'en';
    },
    // 根据category将配置项分组
    groupedSettings() {
        const grouped = {};
        if (this.loading && !this.settings.config.length) {
            for (const [section, fields] of Object.entries(pageSettingGroups)) {
                grouped[this.$t('settingsSearch.page.' + section)] = fields
                    .filter(field => !field.parent)
                    .map(({ id, type, label }) => ({ id, type, label: this.$t(label) }));
            }
            return grouped;
        }
        if (this.settings.config) {
            const cdnEnabled = this.settings.config.some(setting => setting.id === 'assetCdn' && setting.value === true);
            this.settings.config.forEach(setting => {
                if (setting.id === 'assetCdnProvider' && !cdnEnabled) return;
                const category = this.isEn
                    ? (setting.category_en || setting.category || this.$t('sysPage.otherSettings'))
                    : (setting.category || this.$t('sysPage.otherSettings'));
                if (!grouped[category]) {
                    grouped[category] = [];
                }
                grouped[category].push(setting);
            });
        }
        return grouped;
    },
    // 当前选择的上传渠道
    currentUploadChannel() {
        const channelSetting = this.settings.config?.find(s => s.id === 'defaultUploadChannel');
        return channelSetting?.value || '';
    },
    // 当前渠道类型对应的渠道列表
    currentChannelList() {
        return this.availableChannels[this.currentUploadChannel] || [];
    }
},
watch: {
    // 监听上传渠道变化，清空渠道名称（如果不在新列表中）
    currentUploadChannel(newVal, oldVal) {
        if (!this.loading && newVal !== oldVal) {
            const channelNameSetting = this.settings.config?.find(s => s.id === 'defaultChannelName');
            if (channelNameSetting) {
                const newChannelList = this.availableChannels[newVal] || [];
                if (!newChannelList.some(ch => ch.name === channelNameSetting.value)) {
                    channelNameSetting.value = '';
                }
            }
        }
    }
},
methods: {
    localized(item, field) {
        if (this.isEn && item[field + '_en']) return item[field + '_en'];
        return item[field] || '';
    },
    localizedOption(option) {
        if (this.isEn && option.label_en) return option.label_en;
        return option.label;
    },
    handleAnnouncementResizeStart(event, setting) {
        if (setting.id !== 'announcement') return;

        const textarea = event.target.closest?.('textarea');
        if (!textarea) return;

        const rect = textarea.getBoundingClientRect();
        const resizeHandleSize = 24;
        const isResizeHandle = event.clientX >= rect.right - resizeHandleSize
            && event.clientY >= rect.bottom - resizeHandleSize;
        if (!isResizeHandle) return;

        const formItem = textarea.closest('.el-form-item');
        if (this.announcementResizeMouseUpHandler) {
            window.removeEventListener('mouseup', this.announcementResizeMouseUpHandler);
        }

        const startHeight = textarea.offsetHeight;
        textarea.style.height = `${startHeight}px`;
        formItem?.classList.remove('announcement-manual-height');
        this.announcementResizeMouseUpHandler = () => {
            const resizedHeight = textarea.offsetHeight;
            const manualHeight = Math.abs(resizedHeight - startHeight) > 1
                ? resizedHeight
                : this.announcementManualHeight;
            if (manualHeight !== null) {
                this.announcementManualHeight = manualHeight;
                formItem?.style.setProperty('--announcement-manual-height', `${manualHeight}px`);
                formItem?.classList.add('announcement-manual-height');
            }
            this.announcementResizeMouseUpHandler = null;
        };
        window.addEventListener('mouseup', this.announcementResizeMouseUpHandler, { once: true });
    },
    async saveSettings() {
        if (this.saving) return;
        const submitted = JSON.parse(JSON.stringify({ ...this.settings, refreshAnnouncement: this.refreshAnnouncement }));
        this.saving = true;
        try {
            const response = await fetchWithAuth('/api/manage/sysConfig/page', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(submitted)
            });
            requireOk(response);
            if (this.refreshAnnouncement === submitted.refreshAnnouncement) this.refreshAnnouncement = false;
            this.markSettingsSaved({
                config: submitted.config.map(({ id, value }) => ({ id, value })),
                refreshAnnouncement: false
            });
            // 版本尚未通过校验时，允许关闭已启用的 CDN，保存后再限制重新开启。
            const cdnSetting = this.settings.config.find(setting => setting.id === 'assetCdn');
            if (cdnSetting && !cdnSetting.value && this.cdnStatus) {
                cdnSetting.fixed = true;
            }
            this.$message.success(this.$t('sysPage.settingsSaved'));
        } catch (error) {
            showRequestError(this.$message, error, this.$t('floatingSave.failed'));
        } finally {
            this.saving = false;
        }
    },
    // 获取可用渠道列表
    async fetchAvailableChannels() {
        try {
            const response = await axios.get('/api/channels', { signal: this.settingsRequest.signal });
            if (response.data) {
                this.availableChannels = response.data;
            }
        } catch (error) {
            if (!this.settingsRequest.signal.aborted) console.error('Failed to fetch available channels:', error);
        }
    },
    // 后台异步校验前端资源 CDN 可用性，不阻塞页面设置渲染
    async checkAssetCdnStatus() {
        const cdnSetting = this.settings.config?.find(setting => setting.id === 'assetCdn');
        if (!cdnSetting) return;
        this.cdnStatus = 'checking';
        cdnSetting.fixed = !cdnSetting.value;
        try {
            const response = await fetchWithAuth('/api/manage/sysConfig/page?assetCdnStatus=1', { signal: this.settingsRequest.signal });
            if (!response.ok) throw new Error();
            const status = await response.json();
            this.cdnStatus = status.available ? '' : status.reason || 'unreachable';
        } catch {
            this.cdnStatus = 'unreachable';
        }
        cdnSetting.fixed = Boolean(this.cdnStatus) && !cdnSetting.value;
    }
},
beforeUnmount() {
    if (this.announcementResizeMouseUpHandler) {
        window.removeEventListener('mouseup', this.announcementResizeMouseUpHandler);
    }
},
mounted() {
    // 获取可用渠道列表
    this.fetchAvailableChannels();
    this.loadInitialSettings('page', async (data) => {
        this.settings = data;
        // 初始化配置项默认值，并规范化布尔类型
        if (this.settings.config) {
            this.settings.config.forEach(setting => {
                if ((setting.value === undefined || setting.value === null || setting.value === '')
                    && setting.default !== undefined) {
                    setting.value = setting.default;
                }
                if (setting.type === 'boolean') {
                    // 将字符串转换为布尔值
                    if (typeof setting.value === 'string') {
                        setting.value = setting.value === 'true';
                    }
                }
            });
        }
        await this.$nextTick();
        this.markSettingsSaved();
        this.checkAssetCdnStatus();
    });
}
};
</script>

<style scoped>
.page-settings {
    min-height: 500px;
}

/* 部分移动浏览器测得的空行高度为 0。按实际行高和上下内边距保留两行，自动展开至八行。 */
[data-setting="announcement"] :deep(.el-textarea__inner) {
    line-height: 1.5;
    min-height: calc(3em + 10px) !important;
}

.announcement-auto-height :deep(.el-textarea__inner) {
    max-height: calc(12em + 10px);
}

.announcement-manual-height :deep(.el-textarea__inner) {
    height: var(--announcement-manual-height) !important;
}

.announcement-refresh-option {
    width: 100%;
    margin-top: 10px;
    display: flex;
    justify-content: flex-start;
}

.first-settings :deep(.el-form-item:has(.announcement-refresh-option) .el-form-item__content) {
    flex-direction: column;
    align-items: flex-start;
}
</style>
