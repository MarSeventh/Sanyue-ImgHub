<template>
    <div class="security-settings" v-loading="loading">
        <!-- 一级设置：认证管理 -->
        <div class="first-settings">
            <h3 class="first-title">{{ $t('sysSecurity.authManagement') }}</h3>

            <h4 class="second-title">{{ $t('sysSecurity.userAuth') }}</h4>
            <el-form 
                :model="authSettings.user" 
                :disabled="saving"
                :rules = "userPassRules"
                ref = "userPassForm"
                label-width="120px"
            >
                <el-form-item :label="$t('sysSecurity.uploadPassword')" prop="authCode">
                    <div style="display: flex; gap: 8px; width: 100%;">
                        <el-input v-model="authSettings.user.authCode" type="password" show-password @input="handleUserPassInput" autocomplete="new-password" :placeholder="authSettings.user._hasPassword ? $t('sysSecurity.passwordUnchanged') : ''" :disabled="clearUserPassword"/>
                        <el-checkbox v-if="authSettings.user._hasPassword" v-model="clearUserPassword" @change="handleClearUserPassword">{{ $t('sysSecurity.clearPassword') }}</el-checkbox>
                    </div>
                </el-form-item>

                <transition name="fade-slide" mode="out-in">
                    <el-form-item :label="$t('sysSecurity.confirmPassword')" prop="confirmNewUserPassword" v-if="showUserPassConfirm" key="user-confirm">
                        <el-input v-model="authSettings.user.confirmNewUserPassword" type="password" show-password autocomplete="new-password"/>
                    </el-form-item>
                </transition>
            </el-form>
            
            <h4 class="second-title">{{ $t('sysSecurity.adminAuth') }}</h4>
            <el-form 
                :model="authSettings.admin"
                :disabled="saving"
                :rules = "adminPassRules"
                ref = "adminPassForm"
                label-width="120px"
            >
                <el-form-item :label="$t('sysSecurity.adminUsername')" prop="adminUsername">
                    <el-input v-model="authSettings.admin.adminUsername" autocomplete="new-password" :disabled="clearAdminPassword"/>
                </el-form-item>
                <el-form-item :label="$t('sysSecurity.adminPassword')" prop="adminPassword">
                    <div style="display: flex; gap: 8px; width: 100%;">
                        <el-input v-model="authSettings.admin.adminPassword" type="password" show-password @input="handleAdminPassInput" autocomplete="new-password" :placeholder="authSettings.admin._hasPassword ? $t('sysSecurity.passwordUnchanged') : ''" :disabled="clearAdminPassword"/>
                        <el-checkbox v-if="authSettings.admin._hasPassword" v-model="clearAdminPassword" @change="handleClearAdminPassword">{{ $t('sysSecurity.clearPassword') }}</el-checkbox>
                    </div>
                </el-form-item>

                <transition name="fade-slide" mode="out-in">
                    <el-form-item :label="$t('sysSecurity.confirmPassword')" prop="confirmNewAdminPassword" v-if="showAdminPassConfirm" key="admin-confirm">
                        <el-input v-model="authSettings.admin.confirmNewAdminPassword" type="password" show-password autocomplete="new-password"/>
                    </el-form-item>
                </transition>
            </el-form>

            <h4 class="second-title token-title">{{ $t('sysSecurity.apiTokenManagement') }}
                <a class="token-actions">
                    <el-button type="primary" size="small" @click="showCreateTokenDialog = true" circle>
                        <font-awesome-icon icon="plus"/>
                    </el-button>
                </a>
            </h4>
            <div class="token-table-container">
                <el-table 
                    :data="apiTokens" 
                    class="token-table"
                    v-loading="tokenLoading"
                >
                    <el-table-column prop="name" :label="$t('sysSecurity.tokenName')" header-align="center">
                        <template #default="scope">
                            <div class="table-cell-content">{{ scope.row.name }}</div>
                        </template>
                    </el-table-column>
                    <el-table-column prop="token" :label="$t('sysSecurity.tokenValue')" header-align="center">
                        <template #default="scope">
                            <div class="table-cell-content">
                                <span class="token-display">{{ scope.row.token }}</span>
                            </div>
                        </template>
                    </el-table-column>
                    <el-table-column prop="permissions" :label="$t('sysSecurity.permissions')" header-align="center">
                        <template #default="scope">
                            <div class="table-cell-content">
                                <el-tag 
                                    v-for="perm in scope.row.permissions" 
                                    :key="perm" 
                                    size="small" 
                                    class="permission-tag"
                                >
                                    {{ getPermissionText(perm) }}
                                </el-tag>
                            </div>
                        </template>
                    </el-table-column>
                    <el-table-column prop="createdAt" :label="$t('sysSecurity.createdAt')" header-align="center">
                        <template #default="scope">
                            <div class="table-cell-content">{{ formatDate(scope.row.createdAt) }}</div>
                        </template>
                    </el-table-column>
                    <el-table-column :label="$t('sysSecurity.status')" header-align="center" width="90">
                        <template #default="scope">
                            <div class="table-cell-content">
                                <el-tag
                                    :type="getTokenStatus(scope.row.expiresAt).status === 'active' ? 'success' : 'danger'"
                                    size="small"
                                >
                                    {{ getTokenStatus(scope.row.expiresAt).label }}
                                </el-tag>
                            </div>
                        </template>
                    </el-table-column>
                    <el-table-column :label="$t('sysSecurity.expiresAt')" header-align="center">
                        <template #default="scope">
                            <div class="table-cell-content">{{ getTokenStatus(scope.row.expiresAt).expiresText }}</div>
                        </template>
                    </el-table-column>
                    <el-table-column :label="$t('sysSecurity.operation')" fixed="right" header-align="center">
                        <template #default="scope">
                            <div class="table-cell-content action-buttons">
                                <el-button class="action-button" size="small" @click="editToken(scope.row)">{{ $t('sysSecurity.editBtn') }}</el-button>
                                <el-button class="action-button" size="small" type="danger" @click="deleteToken(scope.row.id)">{{ $t('sysSecurity.deleteBtn') }}</el-button>
                            </div>
                        </template>
                    </el-table-column>
                </el-table>
            </div>
        </div>

        <!-- 一级设置：上传管理 -->
        <div class="first-settings">
            <h3 class="first-title">{{ $t('sysSecurity.uploadManagement') }}</h3>            
            <h4 class="second-title">{{ $t('sysSecurity.imageReview') }}
                <el-tooltip :content="$t('sysSecurity.imageReviewTooltip')" placement="top">
                    <font-awesome-icon icon="question-circle" style="margin-left: 5px; cursor: pointer;"/>
                </el-tooltip>
            </h4>         
            <el-form :model="uploadSettings.moderate" label-width="120px" :disabled="saving">
                <el-form-item :label="$t('sysSecurity.enableReview')">
                    <el-switch v-model="uploadSettings.moderate.enabled"/>
                </el-form-item>
                <el-form-item :label="$t('sysSecurity.reviewChannel')">
                    <el-select v-model="uploadSettings.moderate.channel" :placeholder="$t('sysSecurity.reviewChannelPlaceholder')">
                        <el-option label="moderatecontent.com" value="moderatecontent.com"></el-option>
                        <el-option label="nsfwjs" value="nsfwjs"></el-option>
                    </el-select>
                </el-form-item>
                <el-form-item v-if="uploadSettings.moderate.channel === 'moderatecontent.com'" :label="$t('sysSecurity.apiKey')">
                    <el-input v-model="uploadSettings.moderate.moderateContentApiKey"/>
                </el-form-item>
                <el-form-item v-if="uploadSettings.moderate.channel === 'nsfwjs'" :label="$t('sysSecurity.apiPath')">
                    <el-input v-model="uploadSettings.moderate.nsfwApiPath" placeholder="https://nsfwjs.your.domain"/>
                </el-form-item>
            </el-form>

            <h4 class="second-title">{{ $t('sysSecurity.uploadIpManagement') }}
                <el-tooltip :content="$t('sysSecurity.uploadIpTooltip')" placement="top" raw-content>
                    <font-awesome-icon icon="question-circle" style="margin-left: 5px; cursor: pointer;"/>
                </el-tooltip>
            </h4>
            <el-form :model="uploadSettings" label-width="120px" :disabled="saving">
                <el-form-item :label="$t('sysSecurity.recordUploadIp')">
                    <el-switch v-model="uploadSettings.recordUploadIp"/>
                </el-form-item>
                <el-form-item v-if="uploadSettings.recordUploadIp" :label="$t('sysSecurity.ipQuery')">
                    <el-switch v-model="uploadSettings.ipQuery.enabled"/>
                </el-form-item>
                <el-form-item v-if="ipQueryEnabled" :label="$t('sysSecurity.ipQueryChannel')">
                    <el-select v-model="uploadSettings.ipQuery.channel" :placeholder="$t('sysSecurity.ipQueryChannelPlaceholder')">
                        <el-option :label="$t('sysSecurity.customApi')" value="customApi"></el-option>
                    </el-select>
                </el-form-item>
                <template v-if="ipQueryEnabled && uploadSettings.ipQuery.channel === 'customApi'">
                    <el-form-item :label="$t('sysSecurity.apiPath')">
                        <el-input
                            v-model="uploadSettings.ipQuery.customApi.url"
                            placeholder="https://api.example.com/ip"
                        />
                    </el-form-item>
                    <el-form-item :label="$t('sysSecurity.queryParams')">
                        <div class="query-param-list">
                            <div
                                v-for="(param, index) in uploadSettings.ipQuery.customApi.params"
                                :key="index"
                                class="query-param-row"
                            >
                                <el-input
                                    v-model="param.key"
                                    :placeholder="$t('sysSecurity.paramNamePlaceholder')"
                                />
                                <el-input
                                    v-model="param.value"
                                    :placeholder="$t('sysSecurity.paramValuePlaceholder')"
                                />
                                <el-button
                                    type="danger"
                                    plain
                                    circle
                                    @click="removeIpQueryParam(index)"
                                    :disabled="uploadSettings.ipQuery.customApi.params.length <= 1"
                                >
                                    <font-awesome-icon icon="trash-alt"/>
                                </el-button>
                            </div>
                            <el-button type="primary" plain @click="addIpQueryParam">
                                <font-awesome-icon icon="plus"/>
                                <span>{{ $t('sysSecurity.addQueryParam') }}</span>
                            </el-button>
                        </div>
                    </el-form-item>
                    <el-form-item>
                        <template #label>
                            {{ $t('sysSecurity.responseFields') }}
                            <el-tooltip :content="$t('sysSecurity.responseFieldsTip')" placement="top">
                                <font-awesome-icon icon="question-circle" style="margin-left: 5px; cursor: pointer;"/>
                            </el-tooltip>
                        </template>
                        <div class="query-param-list">
                            <div
                                v-for="(field, index) in uploadSettings.ipQuery.customApi.responseFields"
                                :key="index"
                                class="response-field-row"
                            >
                                <el-input
                                    v-model="uploadSettings.ipQuery.customApi.responseFields[index]"
                                    :placeholder="$t('sysSecurity.responseFieldPathPlaceholder')"
                                />
                                <el-button
                                    plain
                                    circle
                                    @click="moveIpQueryResponseField(index, -1)"
                                    :disabled="index === 0"
                                >
                                    <font-awesome-icon icon="arrow-up"/>
                                </el-button>
                                <el-button
                                    plain
                                    circle
                                    @click="moveIpQueryResponseField(index, 1)"
                                    :disabled="index === uploadSettings.ipQuery.customApi.responseFields.length - 1"
                                >
                                    <font-awesome-icon icon="arrow-down"/>
                                </el-button>
                                <el-button
                                    type="danger"
                                    plain
                                    circle
                                    @click="removeIpQueryResponseField(index)"
                                >
                                    <font-awesome-icon icon="trash-alt"/>
                                </el-button>
                            </div>
                            <el-button type="primary" plain @click="addIpQueryResponseField">
                                <font-awesome-icon icon="plus"/>
                                <span>{{ $t('sysSecurity.addResponseField') }}</span>
                            </el-button>
                        </div>
                    </el-form-item>
                </template>
            </el-form>
        </div>

        <!-- 一级设置：访问管理 -->
        <div class="first-settings">
            <h3 class="first-title">{{ $t('sysSecurity.accessManagement') }}</h3>
            <h4 class="second-title">{{ $t('sysSecurity.domainFilter') }}</h4>
            <el-form :model="accessSettings" label-width="120px" :disabled="saving">
                <el-form-item>
                    <template #label>
                        {{ $t('sysSecurity.allowedDomains') }}
                        <el-tooltip :content="$t('sysSecurity.allowedDomainsTooltip')" placement="top" raw-content>
                            <font-awesome-icon icon="question-circle" style="margin-left: 5px; cursor: pointer;"/>
                        </el-tooltip>
                    </template>
                    <el-input v-model="accessSettings.allowedDomains"/>
                </el-form-item>
            </el-form>
            <h4 class="second-title">{{ $t('sysSecurity.whiteListMode') }}</h4>
            <el-form :model="accessSettings" :rules="accessRules" ref="accessForm" label-width="120px" :disabled="saving">
                <el-form-item>
                    <template #label>
                        {{ $t('sysSecurity.enableWhiteList') }}
                        <el-tooltip :content="$t('sysSecurity.enableWhiteListTooltip')" placement="top" raw-content>
                            <font-awesome-icon icon="question-circle" style="margin-left: 5px; cursor: pointer;"/>
                        </el-tooltip>
                    </template>
                    <el-switch v-model="accessSettings.whiteListMode"/>
                </el-form-item>
            </el-form>
            <h4 class="second-title">{{ $t('sysSecurity.imageTransform') }}</h4>
            <el-form :model="accessSettings" :rules="accessRules" ref="imageTransformForm" label-width="120px" :disabled="saving">
                <el-form-item>
                    <template #label>
                        {{ $t('sysSecurity.enableImageTransform') }}
                        <el-tooltip :content="$t('sysSecurity.enableImageTransformTooltip')" placement="top" raw-content>
                            <font-awesome-icon icon="question-circle" style="margin-left: 5px; cursor: pointer;"/>
                        </el-tooltip>
                    </template>
                    <el-switch v-model="accessSettings.imageTransformEnabled"/>
                </el-form-item>
                <el-form-item
                    v-if="accessSettings.imageTransformEnabled"
                    prop="imageTransformAllowedSizes"
                >
                    <template #label>
                        {{ $t('sysSecurity.imageTransformAllowedSizes') }}
                        <el-tooltip :content="$t('sysSecurity.imageTransformAllowedSizesHint')" placement="top" raw-content>
                            <font-awesome-icon icon="question-circle" style="margin-left: 5px; cursor: pointer;"/>
                        </el-tooltip>
                    </template>
                    <el-input
                        v-model="accessSettings.imageTransformAllowedSizes"
                        :placeholder="$t('sysSecurity.imageTransformAllowedSizesPlaceholder')"
                    />
                </el-form-item>
            </el-form>
            <h4 class="second-title">{{ $t('sysSecurity.sessionSecurityPolicy') }}</h4>
            <el-form :model="accessSettings" label-width="120px" :disabled="saving">
                <el-form-item>
                    <template #label>
                        {{ $t('sysSecurity.secureMode') }}
                        <el-tooltip :content="$t('sysSecurity.secureModeTooltip')" placement="top">
                            <font-awesome-icon icon="question-circle" style="margin-left: 5px; cursor: pointer;"/>
                        </el-tooltip>
                    </template>
                    <el-switch v-model="accessSettings.sessionSecure"/>
                </el-form-item>
                <el-form-item :label="$t('sysSecurity.userSessionMaxAge')" prop="userSessionMaxAge">
                    <el-input-number
                        v-model="accessSettings.userSessionMaxAge"
                        :min="1"
                        :max="3650"
                        :step="1"
                        :precision="0"
                        controls-position="right"
                    />
                    <span class="form-item-hint">{{ $t('sysSecurity.sessionMaxAgeUnit') }}</span>
                </el-form-item>
                <el-form-item :label="$t('sysSecurity.adminSessionMaxAge')" prop="adminSessionMaxAge">
                    <el-input-number
                        v-model="accessSettings.adminSessionMaxAge"
                        :min="1"
                        :max="3650"
                        :step="1"
                        :precision="0"
                        controls-position="right"
                    />
                    <span class="form-item-hint">{{ $t('sysSecurity.sessionMaxAgeUnit') }}</span>
                </el-form-item>
            </el-form>
        </div>

        <!-- 悬浮保存按钮 -->
        <FloatingSaveButton :show="!loading && savedSettingsSnapshot !== null" :loading="saving" :dirty="hasUnsavedChanges" @click="saveSettings" />

        <!-- 创建Token对话框 -->
        <el-dialog v-model="showCreateTokenDialog" :title="$t('sysSecurity.createTokenTitle')" :width="dialogWidth">
            <el-form :model="newToken" :rules="tokenRules" ref="tokenForm" label-width="100px">
                <el-form-item :label="$t('sysSecurity.tokenNameLabel')" prop="name">
                    <el-input v-model="newToken.name" :placeholder="$t('sysSecurity.tokenNamePlaceholder')"/>
                </el-form-item>
                <el-form-item :label="$t('sysSecurity.permissionsLabel')" prop="permissions">
                    <el-checkbox-group v-model="newToken.permissions">
                        <el-checkbox label="upload">{{ $t('sysSecurity.permUpload') }}</el-checkbox>
                        <el-checkbox label="delete">{{ $t('sysSecurity.permDelete') }}</el-checkbox>
                        <el-checkbox label="list">{{ $t('sysSecurity.permList') }}</el-checkbox>
                        <el-checkbox label="manage">{{ $t('sysSecurity.permManage') }}</el-checkbox>
                    </el-checkbox-group>
                </el-form-item>
                <el-form-item :label="$t('sysSecurity.neverExpire')">
                    <el-switch v-model="newToken.neverExpire" @change="onCreateNeverExpireChange"/>
                </el-form-item>
                <el-form-item v-if="!newToken.neverExpire" :label="$t('sysSecurity.validPeriod')" prop="expirationValue">
                    <div style="display: flex; gap: 10px; width: 100%;">
                        <el-input-number v-model="newToken.expirationValue" :min="1" :step="1" controls-position="right" style="flex: 1;"/>
                        <el-select v-model="newToken.expirationUnit" style="width: 100px;">
                            <el-option v-for="opt in timeUnitOptions" :key="opt.value" :label="$t(opt.labelKey)" :value="opt.value"/>
                        </el-select>
                    </div>
                </el-form-item>
                <el-form-item v-if="!newToken.neverExpire" :label="$t('sysSecurity.autoDeleteOnExpire')">
                    <el-switch v-model="newToken.autoDelete"/>
                </el-form-item>
            </el-form>
            <template #footer>
                <span class="dialog-footer">
                    <el-button @click="showCreateTokenDialog = false">{{ $t('common.cancel') }}</el-button>
                    <el-button type="primary" @click="createToken">{{ $t('sysSecurity.createBtn') }}</el-button>
                </span>
            </template>
        </el-dialog>

        <!-- 编辑Token对话框 -->
        <el-dialog v-model="showEditTokenDialog" :title="$t('sysSecurity.editTokenTitle')" :width="dialogWidth">
            <el-form :model="editingToken" :rules="editTokenRules" ref="editTokenForm" label-width="100px">
                <el-form-item :label="$t('sysSecurity.tokenNameLabel')">
                    <el-input v-model="editingToken.name" disabled/>
                </el-form-item>
                <el-form-item :label="$t('sysSecurity.permissionsLabel')" prop="permissions">
                    <el-checkbox-group v-model="editingToken.permissions">
                        <el-checkbox label="upload">{{ $t('sysSecurity.permUpload') }}</el-checkbox>
                        <el-checkbox label="delete">{{ $t('sysSecurity.permDelete') }}</el-checkbox>
                        <el-checkbox label="list">{{ $t('sysSecurity.permList') }}</el-checkbox>
                        <el-checkbox label="manage">{{ $t('sysSecurity.permManage') }}</el-checkbox>
                    </el-checkbox-group>
                </el-form-item>
                <el-form-item :label="$t('sysSecurity.neverExpire')">
                    <el-switch v-model="editingToken.neverExpire" @change="onEditNeverExpireChange"/>
                </el-form-item>
                <el-form-item v-if="!editingToken.neverExpire" :label="$t('sysSecurity.validPeriod')" prop="expirationValue">
                    <div style="display: flex; gap: 10px; width: 100%;">
                        <el-input-number v-model="editingToken.expirationValue" :min="1" :step="1" controls-position="right" style="flex: 1;"/>
                        <el-select v-model="editingToken.expirationUnit" style="width: 100px;">
                            <el-option v-for="opt in timeUnitOptions" :key="opt.value" :label="$t(opt.labelKey)" :value="opt.value"/>
                        </el-select>
                    </div>
                </el-form-item>
                <el-form-item v-if="!editingToken.neverExpire" :label="$t('sysSecurity.autoDeleteOnExpire')">
                    <el-switch v-model="editingToken.autoDelete"/>
                </el-form-item>
            </el-form>
            <template #footer>
                <span class="dialog-footer">
                    <el-button @click="showEditTokenDialog = false">{{ $t('common.cancel') }}</el-button>
                    <el-button type="primary" @click="updateToken">{{ $t('sysSecurity.updateBtn') }}</el-button>
                </span>
            </template>
        </el-dialog>

        <!-- Token创建成功对话框 -->
        <el-dialog v-model="showTokenResultDialog" :title="$t('sysSecurity.tokenCreatedTitle')" :width="dialogWidth">
            <div class="token-result">
                <p style="margin-bottom: 15px; color: #e6a23c;">
                    <font-awesome-icon icon="exclamation-triangle" style="margin-right: 5px;"/>
                    {{ $t('sysSecurity.tokenCreatedWarning') }}
                </p>
                <el-form label-width="100px">
                    <el-form-item :label="$t('sysSecurity.tokenNameLabel')">
                        <span>{{ createdToken.name }}</span>
                    </el-form-item>
                    <el-form-item :label="$t('sysSecurity.fullToken')">
                        <el-input v-model="createdToken.token" readonly>
                            <template #append>
                                <el-button @click="copyToken">{{ $t('sysSecurity.copyBtn') }}</el-button>
                            </template>
                        </el-input>
                    </el-form-item>
                </el-form>
            </div>
            <template #footer>
                <span class="dialog-footer">
                    <el-button type="primary" @click="showTokenResultDialog = false">{{ $t('sysSecurity.savedBtn') }}</el-button>
                </span>
            </template>
        </el-dialog>
    </div>
</template>

<script>
import { requireOk, showRequestError } from '@/utils/requestError';
import fetchWithAuth from '@/utils/fetchWithAuth';
import FloatingSaveButton from '@/components/FloatingSaveButton.vue';
import { computeExpiresAt, getTokenStatus } from '@/utils/tokenExpiration';
import unsavedSettings from '@/mixins/unsavedSettings';

export default {
mixins: [unsavedSettings],
components: {
    FloatingSaveButton
},
data() {
    return {
        authSettings: {
            user: {},
            admin: {}
        },
        uploadSettings: {
            moderate: {},
            recordUploadIp: true,
            ipQuery: {
                enabled: false,
                channel: 'customApi',
                customApi: {
                    url: '',
                    params: [{ key: 'ip', value: '{ip}' }],
                    responseFields: []
                }
            }
        },
        accessSettings: {},
        apiTokens: [], // API Token列表
        // 加载状态
        loading: true,
        saving: false,
        tokenLoading: false,

        // 修改密码相关
        oriUserPassword: '', // 原上传密码
        oriAdminPassword: '', // 原管理端密码

        showUserPassConfirm: false, // 显示用户密码确认框
        showAdminPassConfirm: false, // 显示管理密码确认框
        clearUserPassword: false, // 清除用户密码开关
        clearAdminPassword: false, // 清除管理密码开关

        // Token对话框相关
        showCreateTokenDialog: false,
        showEditTokenDialog: false,
        showTokenResultDialog: false,
        
        timeUnitOptions: [
            { labelKey: 'sysSecurity.timeUnitSeconds', value: 's' },
            { labelKey: 'sysSecurity.timeUnitMinutes', value: 'm' },
            { labelKey: 'sysSecurity.timeUnitHours', value: 'h' },
            { labelKey: 'sysSecurity.timeUnitDays', value: 'd' },
            { labelKey: 'sysSecurity.timeUnitMonths', value: 'M' },
            { labelKey: 'sysSecurity.timeUnitYears', value: 'Y' }
        ],
        newToken: {
            name: '',
            owner: '',
            permissions: [],
            neverExpire: true,
            expirationValue: 1,
            expirationUnit: 'd',
            autoDelete: false
        },
        editingToken: {
            id: '',
            name: '',
            owner: '',
            permissions: [],
            neverExpire: true,
            expirationValue: 1,
            expirationUnit: 'd',
            autoDelete: false
        },
        createdToken: {
            name: '',
            token: ''
        }
    };
},
computed: {
    ipQueryEnabled() {
        return this.uploadSettings.recordUploadIp && this.uploadSettings.ipQuery.enabled;
    },
    editableSettings() {
        return {
            auth: {
                user: { authCode: this.authSettings.user.authCode },
                admin: { adminUsername: this.authSettings.admin.adminUsername, adminPassword: this.authSettings.admin.adminPassword }
            },
            upload: this.uploadSettings,
            access: this.accessSettings,
            clearUserPassword: this.clearUserPassword,
            clearAdminPassword: this.clearAdminPassword
        };
    },
    dialogWidth() {
        return window.innerWidth > 768 ? '50%' : '90%';
    },
    userPassRules() {
        return {
            authCode: [
                { validator: (rule, value, callback) => {
                    const urlReservedChars = ['%', '&', '?', '#', '/'];
                    const hasReservedChar = urlReservedChars.some(char => value && value.includes(char));
                    if (hasReservedChar) {
                        callback(new Error(this.$t('sysSecurity.passwordUrlReserved')));
                    } else {
                        callback();
                    }
                }, trigger: 'blur' }
            ],
            confirmNewUserPassword: [
                { validator: (rule, value, callback) => {
                    if (!value) {
                        callback(new Error(this.$t('sysSecurity.confirmUploadPassword')));
                    } else if (value !== this.authSettings.user.authCode) {
                        callback(new Error(this.$t('sysSecurity.passwordMismatch')));
                    } else {
                        callback();
                    }
                }, trigger: 'blur' }
            ]
        };
    },
    adminPassRules() {
        return {
            confirmNewAdminPassword: [
                { validator: (rule, value, callback) => {
                    if (!value) {
                        callback(new Error(this.$t('sysSecurity.confirmAdminPassword')));
                    } else if (value !== this.authSettings.admin.adminPassword) {
                        callback(new Error(this.$t('sysSecurity.passwordMismatch')));
                    } else {
                        callback();
                    }
                }, trigger: 'blur' }
            ]
        };
    },
    accessRules() {
        const validateSessionMaxAge = (rule, value, callback) => {
            if (!Number.isInteger(value) || value < 1 || value > 3650) {
                callback(new Error(this.$t('sysSecurity.sessionMaxAgeInvalid')));
            } else {
                callback();
            }
        };
        const validateImageTransformAllowedSizes = (rule, value, callback) => {
            if (!this.accessSettings.imageTransformEnabled || !value || !value.trim()) {
                callback();
                return;
            }

            const sizes = value.split(',').map(size => size.trim().toLowerCase()).filter(Boolean);
            const valid = sizes.every(size => {
                const match = size.match(/^(auto|[1-9]\d*)x(auto|[1-9]\d*)$/);
                if (!match || (match[1] === 'auto' && match[2] === 'auto')) return false;
                return match.slice(1).every(dimension => dimension === 'auto' || Number(dimension) <= 4096);
            });

            if (!valid) {
                callback(new Error(this.$t('sysSecurity.imageTransformAllowedSizesInvalid')));
            } else {
                callback();
            }
        };

        return {
            userSessionMaxAge: [
                { validator: validateSessionMaxAge, trigger: 'change' }
            ],
            adminSessionMaxAge: [
                { validator: validateSessionMaxAge, trigger: 'change' }
            ],
            imageTransformAllowedSizes: [
                { validator: validateImageTransformAllowedSizes, trigger: ['blur', 'change'] }
            ]
        };
    },
    tokenRules() {
        return {
            name: [
                { required: true, message: this.$t('sysSecurity.tokenNameRequired'), trigger: 'blur' }
            ],
            permissions: [
                { required: true, message: this.$t('sysSecurity.permissionsRequired'), trigger: 'change' }
            ],
            expirationValue: [
                { validator: (rule, value, callback) => {
                    if (!this.newToken.neverExpire && (!value || value <= 0)) {
                        callback(new Error(this.$t('sysSecurity.validPeriodRequired')));
                    } else {
                        callback();
                    }
                }, trigger: 'blur' }
            ]
        };
    },
    editTokenRules() {
        return {
            permissions: [
                { required: true, message: this.$t('sysSecurity.permissionsRequired'), trigger: 'change' }
            ],
            expirationValue: [
                { validator: (rule, value, callback) => {
                    if (!this.editingToken.neverExpire && (!value || value <= 0)) {
                        callback(new Error(this.$t('sysSecurity.validPeriodRequired')));
                    } else {
                        callback();
                    }
                }, trigger: 'blur' }
            ]
        };
    },
},
methods: {
    normalizeUploadSettings(settings = {}) {
        const ipQuery = settings.ipQuery || {};
        const customApi = ipQuery.customApi || {};
        const params = Array.isArray(customApi.params) && customApi.params.length > 0
            ? customApi.params.map(param => ({
                key: param?.key || '',
                value: param?.value || ''
            }))
            : [{ key: 'ip', value: '{ip}' }];
        const responseFields = Array.isArray(customApi.responseFields)
            ? customApi.responseFields.map(field => {
                if (typeof field === 'string') return field;
                return field?.path || '';
            })
            : [];

        return {
            ...settings,
            moderate: settings.moderate || {},
            recordUploadIp: settings.recordUploadIp ?? true,
            ipQuery: {
                enabled: ipQuery.enabled ?? false,
                channel: ipQuery.channel || 'customApi',
                customApi: {
                    url: customApi.url || '',
                    params,
                    responseFields
                }
            }
        };
    },
    addIpQueryParam() {
        this.uploadSettings.ipQuery.customApi.params.push({ key: '', value: '' });
    },
    removeIpQueryParam(index) {
        if (this.uploadSettings.ipQuery.customApi.params.length <= 1) return;
        this.uploadSettings.ipQuery.customApi.params.splice(index, 1);
    },
    addIpQueryResponseField() {
        this.uploadSettings.ipQuery.customApi.responseFields.push('');
    },
    removeIpQueryResponseField(index) {
        this.uploadSettings.ipQuery.customApi.responseFields.splice(index, 1);
    },
    moveIpQueryResponseField(index, direction) {
        const fields = this.uploadSettings.ipQuery.customApi.responseFields;
        const targetIndex = index + direction;
        if (targetIndex < 0 || targetIndex >= fields.length) return;
        const [field] = fields.splice(index, 1);
        fields.splice(targetIndex, 0, field);
    },
    handleUserPassInput() {
        if (this.authSettings.user.authCode !== this.oriUserPassword) {
            this.showUserPassConfirm = true;
        } else {
            this.showUserPassConfirm = false;
        }
    },
    handleAdminPassInput() {
        if (this.authSettings.admin.adminPassword !== this.oriAdminPassword) {
            this.showAdminPassConfirm = true;
        } else {
            this.showAdminPassConfirm = false;
        }
    },
    handleClearUserPassword(checked) {
        if (checked) {
            this.authSettings.user.authCode = '';
            this.showUserPassConfirm = false;
        }
    },
    handleClearAdminPassword(checked) {
        if (checked) {
            this.authSettings.admin.adminPassword = '';
            this.authSettings.admin.adminUsername = '';
            this.showAdminPassConfirm = false;
        }
    },
    
    // Token相关方法
    getPermissionText(permission) {
        const permissionMap = {
            'upload': this.$t('sysSecurity.permUpload'),
            'delete': this.$t('sysSecurity.permDelete'), 
            'list': this.$t('sysSecurity.permList'),
            'manage': this.$t('sysSecurity.permManage')
        };
        return permissionMap[permission] || permission;
    },
    
    formatDate(dateString) {
        return new Date(dateString).toLocaleString('zh-CN');
    },
    
    async loadApiTokens() {
        this.tokenLoading = true;
        try {
            const response = await fetchWithAuth('/api/manage/apiTokens');
            const data = await requireOk(response).json();
            this.apiTokens = data.tokens || [];
        } catch (error) {
            showRequestError(this.$message, error, this.$t('sysSecurity.tokenListFailed'));
        } finally {
            this.tokenLoading = false;
        }
    },
    
    createToken() {
        this.$refs.tokenForm.validate(async (valid) => {
            if (!valid) return;
            
            try {
                this.newToken.owner = 'admin'; // 默认所有Token归属管理员
                
                let expiresAt = null;
                let autoDelete = false;
                if (!this.newToken.neverExpire) {
                    expiresAt = computeExpiresAt(new Date(), this.newToken.expirationValue, this.newToken.expirationUnit);
                    autoDelete = this.newToken.autoDelete;
                }
                
                const response = await fetchWithAuth('/api/manage/apiTokens', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        name: this.newToken.name,
                        owner: this.newToken.owner,
                        permissions: this.newToken.permissions,
                        expiresAt,
                        autoDelete
                    })
                });
                
                requireOk(response, { allowBusinessErrors: true });
                const data = await response.json();
                
                if (response.ok) {
                    this.createdToken = {
                        name: data.name,
                        token: data.token
                    };
                    this.showCreateTokenDialog = false;
                    this.showTokenResultDialog = true;
                    this.newToken = { name: '', owner: '', permissions: [], neverExpire: true, expirationValue: 1, expirationUnit: 'd', autoDelete: false };
                    await this.loadApiTokens();
                    this.$message.success(this.$t('sysSecurity.tokenCreateSuccess'));
                } else {
                    this.$message.error(data.error || this.$t('sysSecurity.tokenCreateFailed'));
                }
            } catch (error) {
                showRequestError(this.$message, error, this.$t('sysSecurity.tokenCreateFailed'));
            }
        });
    },
    
    editToken(token) {
        const hasExpiration = token.expiresAt !== null && token.expiresAt !== undefined;
        this.editingToken = {
            id: token.id,
            name: token.name,
            owner: token.owner,
            permissions: [...token.permissions],
            neverExpire: !hasExpiration,
            expirationValue: 1,
            expirationUnit: 'd',
            autoDelete: token.autoDelete || false
        };
        this.showEditTokenDialog = true;
    },
    
    updateToken() {
        this.$refs.editTokenForm.validate(async (valid) => {
            if (!valid) return;
            
            try {
                let expiresAt = null;
                let autoDelete = false;
                if (!this.editingToken.neverExpire) {
                    expiresAt = computeExpiresAt(new Date(), this.editingToken.expirationValue, this.editingToken.expirationUnit);
                    autoDelete = this.editingToken.autoDelete;
                }
                
                const response = await fetchWithAuth('/api/manage/apiTokens', {
                    method: 'PUT',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        tokenId: this.editingToken.id,
                        permissions: this.editingToken.permissions,
                        expiresAt,
                        autoDelete
                    })
                });
                
                requireOk(response, { allowBusinessErrors: true });
                const data = await response.json();
                
                if (response.ok) {
                    this.showEditTokenDialog = false;
                    await this.loadApiTokens();
                    this.$message.success(this.$t('sysSecurity.tokenUpdateSuccess'));
                } else {
                    this.$message.error(data.error || this.$t('sysSecurity.tokenUpdateFailed'));
                }
            } catch (error) {
                showRequestError(this.$message, error, this.$t('sysSecurity.tokenUpdateFailed'));
            }
        });
    },
    
    async deleteToken(tokenId) {
        try {
            await this.$confirm(this.$t('sysSecurity.tokenDeleteConfirm'), this.$t('sysSecurity.tokenDeleteConfirmTitle'), {
                confirmButtonText: this.$t('sysSecurity.tokenDeleteConfirmOk'),
                cancelButtonText: this.$t('sysSecurity.tokenDeleteConfirmCancel'),
                type: 'warning'
            });
            
            const response = await fetchWithAuth(`/api/manage/apiTokens?id=${tokenId}`, {
                method: 'DELETE'
            });
            
            requireOk(response, { allowBusinessErrors: true });
            const data = await response.json();
            
            if (response.ok) {
                await this.loadApiTokens();
                this.$message.success(this.$t('sysSecurity.tokenDeleteSuccess'));
            } else {
                this.$message.error(data.error || this.$t('sysSecurity.tokenDeleteFailed'));
            }
        } catch (error) {
            if (error !== 'cancel') {
                showRequestError(this.$message, error, this.$t('sysSecurity.tokenDeleteFailed'));
            }
        }
    },
    
    async copyToken() {
        try {
            await navigator.clipboard.writeText(this.createdToken.token);
            this.$message.success(this.$t('sysSecurity.tokenCopied'));
        } catch (error) {
            this.$message.error(this.$t('sysSecurity.copyFailed'));
        }
    },
    
    onCreateNeverExpireChange(val) {
        if (val) {
            this.newToken.autoDelete = false;
        }
    },
    
    onEditNeverExpireChange(val) {
        if (val) {
            this.editingToken.autoDelete = false;
        }
    },
    
    getTokenStatus(expiresAt) {
        return getTokenStatus(expiresAt);
    },
    
    saveSettings() {
        if (this.saving) return;
        this.saving = true;
        // 所有表单的Promise数组
        let validationPromises = [];

        // 验证用户密码表单
        validationPromises.push(new Promise((resolve) => {
            this.$refs.userPassForm.validate((valid) => {
                resolve(valid);
            });
        }));

        // 验证管理密码表单
        validationPromises.push(new Promise((resolve) => {
            this.$refs.adminPassForm.validate((valid) => {
                resolve(valid);
            });
        }));

        // 验证会话安全策略表单
        validationPromises.push(new Promise((resolve) => {
            this.$refs.accessForm.validate((valid) => {
                resolve(valid);
            });
        }));

        validationPromises.push(new Promise((resolve) => {
            this.$refs.imageTransformForm.validate((valid) => {
                resolve(valid);
            });
        }));

        // 等待所有验证完成
        return Promise.all(validationPromises).then((results) => {
            const isValid = results.every(valid => valid);

            if (!isValid) {
                return;
            }

            // 验证会话有效期为 1-3650 的正整数
            if (this.accessSettings.userSessionMaxAge < 1 ||
                !Number.isInteger(this.accessSettings.userSessionMaxAge) ||
                this.accessSettings.userSessionMaxAge > 3650 ||
                this.accessSettings.adminSessionMaxAge < 1 ||
                !Number.isInteger(this.accessSettings.adminSessionMaxAge) ||
                this.accessSettings.adminSessionMaxAge > 3650) {
                this.$message.error(this.$t('sysSecurity.sessionMaxAgeInvalid'));
                return;
            }

            const settings = JSON.parse(JSON.stringify({
                auth: this.authSettings,
                upload: this.uploadSettings,
                access: this.accessSettings
            }));
            // 不保存确认密码相关字段
            delete settings.auth.user.confirmNewUserPassword;
            delete settings.auth.admin.confirmNewAdminPassword;

            // 标记清除密码
            if (this.clearUserPassword) {
                settings.auth.user._clear = true;
                settings.auth.user.authCode = '';
            }
            if (this.clearAdminPassword) {
                settings.auth.admin._clear = true;
                settings.auth.admin.adminPassword = '';
            }

            return fetchWithAuth('/api/manage/sysConfig/security', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(settings)
            }).then(res => {
                requireOk(res);
                return res.json();
            }).then((data) => {
                // 管理端密码变更后，当前会话已被清除，需要重新登录
                if (data.adminPasswordChanged) {
                    this.markSettingsSaved();
                    const msg = this.$t('sysSecurity.adminPasswordChangedRelogin');
                    this.$message.warning(msg);
                    setTimeout(() => {
                        this.$store.commit('setAdminLoggedIn', false);
                        this.$router.push('/adminLogin');
                    }, 1500);
                    return;
                }

                this.$message.success(this.$t('sysSecurity.settingsSaved'));
                // 保存成功后重置密码字段为空（后端已处理）
                this.authSettings.user.authCode = '';
                this.authSettings.admin.adminPassword = '';
                this.authSettings.user.confirmNewUserPassword = '';
                this.authSettings.admin.confirmNewAdminPassword = '';
                this.oriUserPassword = '';
                this.oriAdminPassword = '';
                // 标记已有密码（如果用户刚设置了密码，且不是清除操作）
                if (settings.auth.user.authCode && !settings.auth.user._clear) {
                    this.authSettings.user._hasPassword = true;
                } else if (settings.auth.user._clear) {
                    this.authSettings.user._hasPassword = false;
                }
                if (settings.auth.admin.adminPassword && !settings.auth.admin._clear) {
                    this.authSettings.admin._hasPassword = true;
                } else if (settings.auth.admin._clear) {
                    this.authSettings.admin._hasPassword = false;
                }
                this.showUserPassConfirm = false;
                this.showAdminPassConfirm = false;
                this.clearUserPassword = false;
                this.clearAdminPassword = false;
                this.markSettingsSaved();
            });
        }).catch(error => {
            showRequestError(this.$message, error, this.$t('floatingSave.failed'));
        }).finally(() => {
            this.saving = false;
        });
    }
},
mounted() {
    this.loading = true;
    // 获取安全设置
    fetchWithAuth('/api/manage/sysConfig/security')
    .then(response => requireOk(response).json())
    .then(async (data) => {
        this.authSettings = data.auth;
        this.uploadSettings = this.normalizeUploadSettings(data.upload);
        this.accessSettings = {
            imageTransformEnabled: false,
            imageTransformAllowedSizes: '',
            ...data.access
        };

        // 密码从后端返回为空（安全考虑），记录原始空值
        this.oriUserPassword = '';
        this.oriAdminPassword = '';
        this.authSettings.user.confirmNewUserPassword = '';
        this.authSettings.admin.confirmNewAdminPassword = '';
        await this.$nextTick();
        this.markSettingsSaved();
        
        // 加载API Token列表
        this.loadApiTokens();
    })
    .catch(error => showRequestError(this.$message, error, this.$t('request.loadFailed')))
    .finally(() => {
        this.loading = false;
    });
}
};
</script>

<style scoped>
.security-settings {
    min-height: 500px;
}

.first-settings {
    margin-bottom: 40px;
}

.first-title {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 20px;
    padding-bottom: 12px;
    border-bottom: 2px solid var(--el-color-primary-light-7);
}

.second-title {
    display: flex;
    align-items: center;
    gap: 8px;
    text-align: start;
    margin-left: 0;
    margin-bottom: 16px;
    padding-bottom: 8px;
    border-bottom: 1px solid var(--el-border-color-lighter);
}

/* 表单样式 - 上下排列左对齐(对齐系统状态卡片风格,无 hover 动效) */
.first-settings :deep(.el-form) {
    padding: 20px 24px;
    background-color: var(--glass-bg) !important;
    backdrop-filter: blur(20px) saturate(1.4);
    -webkit-backdrop-filter: blur(20px) saturate(1.4);
    border-radius: 16px;
    border: 1px solid var(--glass-border);
    margin-bottom: 20px;
    box-shadow: var(--glass-shadow);
}

.first-settings :deep(.el-form-item) {
    margin-bottom: 20px;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
}

.first-settings :deep(.el-form-item:last-child) {
    margin-bottom: 0;
}

.first-settings :deep(.el-form-item__label) {
    text-align: left;
    padding-bottom: 8px;
    font-weight: 500;
    color: var(--el-text-color-primary);
    width: auto !important;
    display: flex;
    align-items: center;
    gap: 5px;
}

.first-settings :deep(.el-form-item__content) {
    width: 100%;
    max-width: 400px;
    margin-left: 0 !important;
}

.first-settings :deep(.el-input) {
    width: 100%;
}

.first-settings :deep(.el-select) {
    width: 100%;
}

.first-settings :deep(.el-switch) {
    --el-switch-on-color: var(--el-color-primary);
}

.form-item-hint {
    display: inline-block;
    margin-left: 8px;
    font-size: 14px;
    color: var(--el-text-color-regular);
    line-height: 32px;
    vertical-align: middle;
}

.query-param-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
    width: 100%;
}

.query-param-row {
    display: grid;
    grid-template-columns: minmax(120px, 1fr) minmax(160px, 1.4fr) auto;
    gap: 8px;
    align-items: center;
    width: 100%;
}

.response-field-row {
    display: grid;
    grid-template-columns: minmax(180px, 1fr) auto auto auto;
    gap: 4px;
    align-items: center;
    width: 100%;
}

.response-field-row :deep(.el-button + .el-button) {
    margin-left: 0;
}

.token-title {
    display: flex;
    align-items: center;
    justify-content: space-between;
}

.token-actions {
    margin-left: 5px;
}

.token-table-container {
    display: flex;
    justify-content: center;
    margin-top: 20px;
    width: 100%;
    overflow: hidden;
}

.token-table {
    width: 100%;
    border-radius: 12px !important;
    overflow: hidden;
    box-shadow: var(--glass-shadow);
    background-color: var(--glass-bg) !important;
    backdrop-filter: blur(20px) saturate(1.4);
    -webkit-backdrop-filter: blur(20px) saturate(1.4);
    border: 1px solid var(--glass-border);
}

.token-table :deep(.el-table__header-wrapper) {
    border-radius: 12px 12px 0 0;
}

.token-table :deep(.el-table__body-wrapper) {
    border-radius: 0 0 12px 12px;
    background: transparent;
}

.token-table :deep(.el-table) {
    border-radius: 12px;
    background: transparent;
}

.token-table :deep(.el-table__header) {
    background-color: color-mix(in srgb, var(--el-text-color-primary) 4%, transparent);
}

.token-table :deep(.el-table th) {
    background-color: color-mix(in srgb, var(--el-text-color-primary) 4%, transparent) !important;
    border-bottom: 1px solid var(--glass-border);
    text-align: center;
}

.token-table :deep(.el-table td) {
    background-color: transparent !important;
    border-bottom: 1px solid var(--glass-border);
}
html.dark .token-table :deep(.el-table th) {
    background-color: color-mix(in srgb, var(--el-text-color-primary) 5%, transparent) !important;
}
html.dark .token-table :deep(.el-table td) {
    border-bottom: 1px solid var(--glass-border);
}

.token-table :deep(.el-table__row:hover td) {
    background-color: color-mix(in srgb, var(--el-text-color-primary) 3%, transparent) !important;
}
html.dark .token-table :deep(.el-table__row:hover td) {
    background-color: color-mix(in srgb, var(--el-text-color-primary) 5%, transparent) !important;
}

.token-table :deep(.el-table__row:last-child td) {
    border-bottom: none;
}

.table-cell-content {
    display: flex;
    justify-content: center;
    align-items: center;
    flex-wrap: wrap;
    gap: 4px;
    padding: 8px 4px;
    min-height: 40px;
    text-align: center;
}

.action-buttons {
    gap: 8px;
}

.action-button {
    margin-left: 0;
}

.permission-tag {
    margin: 2px !important;
}

.token-display {
    font-family: 'Courier New', monospace;
    background-color: var(--text-bg-color);
    padding: 4px 8px;
    border-radius: 6px;
    font-size: 12px;
    word-break: break-all;
    text-align: center;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
}

/* 响应式布局 */
@media (max-width: 768px) {
    .first-settings :deep(.el-form) {
        padding: 12px 15px;
    }
    
    .first-settings :deep(.el-form-item__content) {
        max-width: 100%;
    }

    .query-param-row {
        grid-template-columns: 1fr;
    }

    .response-field-row {
        grid-template-columns: 1fr auto auto auto;
    }
    
    .token-table-container {
        padding: 0 10px;
    }
    
    .table-cell-content {
        padding: 6px 2px;
        min-height: 36px;
    }
    
    .token-display {
        font-size: 11px;
        padding: 3px 6px;
    }
}

@media (max-width: 480px) {
    .token-table-container {
        padding: 0 5px;
    }
    
    .table-cell-content {
        padding: 4px 2px;
        min-height: 32px;
        font-size: 12px;
    }
    
    .action-buttons .el-button {
        padding: 4px 8px;
        font-size: 12px;
    }
    
    .permission-tag {
        font-size: 11px;
        padding: 0 4px;
        height: 20px;
        line-height: 20px;
    }
}

.token-result {
    padding: 10px 0;
}

.token-result .el-form-item {
    margin-bottom: 20px;
}

.dialog-footer {
    display: flex;
    justify-content: flex-end;
    gap: 10px;
}

/* 确认密码框的动画效果 */
.fade-slide-enter-active, .fade-slide-leave-active {
    transition: all 0.3s ease-in-out;
}

.fade-slide-enter-from {
    opacity: 0;
    transform: translateY(-10px);
}

.fade-slide-leave-to {
    opacity: 0;
    transform: translateY(-10px);
}

.fade-slide-enter-to, .fade-slide-leave-from {
    opacity: 1;
    transform: translateY(0);
}

:deep(.el-dialog) {
    border-radius: 12px;
    background-color: var(--dialog-bg-color);
    border: 1px solid var(--glass-border);
    box-shadow: var(--dialog-box-shadow);
}
</style>
