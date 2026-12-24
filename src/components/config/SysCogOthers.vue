<template>
    <div class="others-settings">
        <!-- 一级设置：其他设置 -->
        <div class="first-settings">
            <h3 data-setting="sysOthers.remoteTelemetry" class="first-title">{{ $t('sysOthers.remoteTelemetry') }}
                <el-tooltip :content="$t('sysOthers.remoteTelemetryTooltip')" placement="right">
                    <font-awesome-icon icon="question-circle" style="margin-left: 5px; cursor: pointer;"/>
                </el-tooltip>
            </h3>
            <el-form :model="settings.telemetry" label-width="120px">
                <el-form-item :label="$t('sysOthers.enable')">
                    <el-switch v-model="settings.telemetry.enabled" :disabled="settings.telemetry.fixed"></el-switch>
                </el-form-item>
            </el-form>
            <h3 data-setting="sysOthers.cloudflareApiToken" class="first-title">{{ $t('sysOthers.cloudflareApiToken') }}
                <el-tooltip :content="$t('sysOthers.cloudflareApiTokenTooltip')" placement="right" raw-content>
                    <font-awesome-icon icon="question-circle" style="margin-left: 5px; cursor: pointer;"/>
                </el-tooltip>
            </h3>
            <el-form :model="settings.cloudflareApiToken" label-width="120px">
                <el-form-item data-setting="sysOthers.zoneId" :label="$t('sysOthers.zoneId')">
                    <el-input v-model="settings.cloudflareApiToken.CF_ZONE_ID" :disabled="settings.cloudflareApiToken.fixed"></el-input>
                </el-form-item>
                <el-form-item class="pair-start" data-setting="sysOthers.accountEmail" :label="$t('sysOthers.accountEmail')">
                    <el-input v-model="settings.cloudflareApiToken.CF_EMAIL" :disabled="settings.cloudflareApiToken.fixed"></el-input>
                </el-form-item>
                <el-form-item data-setting="settingsSearch.apiKey" label="API Key">
                    <el-input v-model="settings.cloudflareApiToken.CF_API_KEY" :disabled="settings.cloudflareApiToken.fixed" type="password" show-password autocomplete="new-password"></el-input>
                </el-form-item>
            </el-form>
            <h3 data-setting="sysOthers.randomImageApi" class="first-title">{{ $t('sysOthers.randomImageApi') }}
                <el-tooltip :content="$t('sysOthers.randomImageApiTooltip')" placement="right">
                    <font-awesome-icon icon="question-circle" style="margin-left: 5px; cursor: pointer;"/>
                </el-tooltip>
            </h3>
            <el-form :model="settings.randomImageAPI" label-width="120px">
                <el-form-item class="pair-start" :label="$t('sysOthers.enable')">
                    <el-switch v-model="settings.randomImageAPI.enabled" :disabled="settings.randomImageAPI.fixed"></el-switch>
                </el-form-item>
                <el-form-item data-setting="sysOthers.directory" prop="randomImageAPI.allowedDir">
                    <template #label>
                        <span>{{ $t('sysOthers.directory') }}</span>
                        <el-tooltip :content="$t('sysOthers.directoryTooltip')" placement="right" raw-content>
                            <font-awesome-icon icon="question-circle" style="margin-left: 5px; cursor: pointer;"/>
                        </el-tooltip>
                    </template>
                    <el-input v-model="settings.randomImageAPI.allowedDir" :disabled="settings.randomImageAPI.fixed"></el-input>
                </el-form-item>
            </el-form>
            <h3 data-setting="sysOthers.publicBrowse" class="first-title">{{ $t('sysOthers.publicBrowse') }}
                <el-tooltip :content="$t('sysOthers.publicBrowseTooltip')" placement="right" raw-content>
                    <font-awesome-icon icon="question-circle" style="margin-left: 5px; cursor: pointer;"/>
                </el-tooltip>
            </h3>
            <el-form :model="settings.publicBrowse" label-width="120px">
                <el-form-item class="pair-start" :label="$t('sysOthers.enable')">
                    <el-switch v-model="settings.publicBrowse.enabled" :disabled="settings.publicBrowse.fixed"></el-switch>
                </el-form-item>
                <el-form-item data-setting="sysOthers.openDirectory" prop="publicBrowse.allowedDir">
                    <template #label>
                        <span>{{ $t('sysOthers.openDirectory') }}</span>
                        <el-tooltip placement="right" raw-content>
                            <template #content>
                                <div style="max-width: 320px; line-height: 1.6;" v-html="$t('sysOthers.openDirectoryTooltip')">
                                </div>
                            </template>
                            <font-awesome-icon icon="question-circle" style="margin-left: 5px; cursor: pointer;"/>
                        </el-tooltip>
                    </template>
                    <el-input v-model="settings.publicBrowse.allowedDir" :disabled="settings.publicBrowse.fixed" placeholder="wallpaper,photos,album"></el-input>
                </el-form-item>
            </el-form>
            <h3 data-setting="sysOthers.webdav" class="first-title">{{ $t('sysOthers.webdav') }}
                <el-tooltip :content="$t('sysOthers.webdavTooltip')" placement="right" raw-content>
                    <font-awesome-icon icon="question-circle" style="margin-left: 5px; cursor: pointer;"/>
                </el-tooltip>
            </h3>
            <el-form :model="settings.webDAV" label-width="120px">
                <el-form-item :label="$t('sysOthers.enable')">
                    <el-switch v-model="settings.webDAV.enabled" :disabled="settings.webDAV.fixed"></el-switch>
                </el-form-item>
                <el-form-item class="pair-start" data-setting="sysOthers.webdavUsername" :label="$t('sysOthers.webdavUsername')">
                    <el-input v-model="settings.webDAV.username" :disabled="settings.webDAV.fixed"></el-input>
                </el-form-item>
                <el-form-item data-setting="sysOthers.webdavPassword" :label="$t('sysOthers.webdavPassword')">
                    <el-input v-model="settings.webDAV.password" :disabled="settings.webDAV.fixed" type="password" show-password autocomplete="new-password"></el-input>
                </el-form-item>
                <hr>
                <el-form-item data-setting="sysOthers.webdavUploadChannel" :label="$t('sysOthers.webdavUploadChannel')">
                    <el-select v-model="settings.webDAV.uploadChannel" :disabled="settings.webDAV.fixed" :placeholder="$t('sysOthers.webdavDefaultChannel')" clearable>
                        <el-option label="Telegram" value="telegram"></el-option>
                        <el-option label="Cloudflare R2" value="cfr2"></el-option>
                        <el-option label="S3" value="s3"></el-option>
                        <el-option label="Discord" value="discord"></el-option>
                        <el-option label="HuggingFace" value="huggingface"></el-option>
                        <el-option label="WebDAV" value="webdav"></el-option>
                    </el-select>
                </el-form-item>
                <el-form-item data-setting="sysOthers.webdavChannelName" :label="$t('sysOthers.webdavChannelName')" v-if="settings.webDAV.uploadChannel && webdavChannelList.length > 1">
                    <el-select v-model="settings.webDAV.channelName" :disabled="settings.webDAV.fixed" :placeholder="$t('uploadSettings.autoSelect')" clearable>
                        <el-option
                            v-for="ch in webdavChannelList"
                            :key="ch.name"
                            :label="ch.name"
                            :value="ch.name"
                        ></el-option>
                    </el-select>
                </el-form-item>
            </el-form>
        </div>

    
        <!-- 悬浮保存按钮 -->
        <FloatingSaveButton :show="!loading && savedSettingsSnapshot !== null" :loading="saving" :dirty="hasUnsavedChanges" @click="saveSettings" />
    </div>
</template>

<script>
import settingsLoader from '@/mixins/settingsLoader';
import { requireOk, showRequestError } from '@/utils/requestError';
import fetchWithAuth from '@/utils/fetchWithAuth';
import FloatingSaveButton from '@/components/FloatingSaveButton.vue';
import unsavedSettings from '@/mixins/unsavedSettings';
export default {
mixins: [settingsLoader, unsavedSettings],
components: {
    FloatingSaveButton
},
data() {
    return {
        settings: {
            telemetry: {},
            randomImageAPI: {},
            cloudflareApiToken: {},
            webDAV: {},
            publicBrowse: {}
        },
        availableChannels: {}, // 可用渠道列表
        saving: false
    };
},
computed: {
    editableSettings() { return this.settings; },
    // WebDAV 当前渠道类型对应的渠道列表
    webdavChannelList() {
        const channelType = this.settings.webDAV?.uploadChannel;
        return channelType ? (this.availableChannels[channelType] || []) : [];
    }
},
watch: {
    'settings.webDAV.uploadChannel'() {
        // 切换渠道类型时清空指定的渠道名称
        if (!this.loading && this.settings.webDAV) {
            this.settings.webDAV.channelName = '';
        }
    }
},
methods: {
    async saveSettings() {
        if (this.saving) return;
        const submitted = JSON.parse(JSON.stringify(this.settings));
        this.saving = true;
        try {
            const response = await fetchWithAuth('/api/manage/sysConfig/others', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(submitted)
            });
            requireOk(response);
            this.markSettingsSaved(submitted);
            this.$message.success(this.$t('sysOthers.settingsSaved'));
        } catch (error) {
            showRequestError(this.$message, error, this.$t('floatingSave.failed'));
        } finally {
            this.saving = false;
        }
    },
    async fetchAvailableChannels() {
        try {
            const response = await fetchWithAuth('/api/channels', { signal: this.settingsRequest.signal });
            if (response.ok) {
                this.availableChannels = await response.json();
            }
        } catch (error) {
            if (!this.settingsRequest.signal.aborted) console.error('Failed to fetch available channels:', error);
        }
    }
},
mounted() {
    this.loadInitialSettings('others', async (data) => {
        this.settings = data;
        await this.$nextTick();
        this.markSettingsSaved();
    });
    // 获取可用渠道列表
    this.fetchAvailableChannels();
}
};
</script>

<style scoped>
.others-settings {
    min-height: 500px;
}

</style>
