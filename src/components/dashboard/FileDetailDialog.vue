<template>
    <el-dialog :title="$t('fileDetail.title')" v-model="visible" :width="dialogWidth" class="file-detail-dialog" @open="resetDetailView" @opened="handleDetailOpened">
        <div ref="detailStart" class="detail-actions">
            <template v-if="!isEditing">
                <el-dropdown :key="file?.name" trigger="click" placement="bottom-start" :show-arrow="false"
                    :max-height="340" @command="runTool">
                    <el-button class="toolbox-trigger" :aria-label="$t('fileDetail.toolbox')">
                        <font-awesome-icon icon="th-large" />
                        <font-awesome-icon icon="chevron-down" class="toolbox-arrow" />
                    </el-button>
                    <template #dropdown>
                        <el-dropdown-menu class="file-toolbox">
                            <el-dropdown-item v-for="tool in tools" :key="tool.id" :command="tool.id"
                                :divided="tool.divided" :disabled="tool.disabled">
                                <font-awesome-icon :icon="tool.icon" class="tool-icon" />
                                {{ $t('fileDetail.' + tool.label) }}
                            </el-dropdown-item>
                        </el-dropdown-menu>
                    </template>
                </el-dropdown>
                <div class="detail-shortcuts">
                    <el-tooltip :content="$t('fileDetail.download')" placement="top">
                        <el-button text :aria-label="$t('fileDetail.download')" @click="$emit('download')">
                            <font-awesome-icon icon="download" />
                        </el-button>
                    </el-tooltip>
                    <el-tooltip :content="$t('fileDetail.edit')" placement="top">
                        <el-button text :aria-label="$t('fileDetail.edit')" @click="startEdit">
                            <font-awesome-icon icon="edit" />
                        </el-button>
                    </el-tooltip>
                    <el-tooltip :content="$t('fileDetail.deleteBtn')" placement="top">
                        <el-button text type="danger" :aria-label="$t('fileDetail.deleteBtn')" @click="$emit('delete')">
                            <font-awesome-icon icon="trash-alt" />
                        </el-button>
                    </el-tooltip>
                </div>
            </template>
            <template v-else>
                <el-button :disabled="editSaving" @click="cancelEdit">{{ $t('fileDetail.cancel') }}</el-button>
                <el-button type="primary" :loading="editSaving" :disabled="metadataSaving && !editSaving" @click="saveMetadata()">
                    {{ $t('fileDetail.save') }}
                </el-button>
            </template>
        </div>
        <div class="link-section">
            <el-tabs v-model="activeTab">
                <el-tab-pane v-for="entry in linkEntries" :key="entry.key" :label="entry.label" :name="entry.key">
                    <el-input :model-value="entry.value" :aria-label="entry.label" readonly @click="handleUrlClick"></el-input>
                </el-tab-pane>
            </el-tabs>
            <div class="link-pickers">
                <div class="link-content-picker">
                    <span class="link-label">{{ $t('settings.linkContent') }}</span>
                    <el-select v-if="viewportWidth <= 540 && availableContents.length > 1"
                        v-model="selectedContent" :aria-label="$t('settings.linkContent')">
                        <el-option v-for="content in availableContents" :key="content" :value="content" :label="contentLabel(content)" />
                    </el-select>
                    <el-radio-group v-else v-model="selectedContent" :aria-label="$t('settings.linkContent')">
                        <el-radio v-for="content in availableContents" :key="content" :label="content">
                            {{ contentLabel(content) }}
                        </el-radio>
                    </el-radio-group>
                </div>
                <div v-if="selectedContent !== 'tgId'" class="link-content-picker">
                    <span class="link-label">{{ $t('settings.descriptionContent') }}</span>
                    <el-radio-group v-model="selectedDescription" :aria-label="$t('settings.descriptionContent')">
                        <el-radio value="title">{{ $t('settings.linkTitle') }}</el-radio>
                        <el-radio value="description" :disabled="!hasDescription">{{ $t('settings.linkDescription') }}</el-radio>
                    </el-radio-group>
                </div>
            </div>
            <p v-if="contentFallback" class="link-content-hint">{{ $t('settings.linkContentFallback') }}</p>
        </div>
        <div ref="detailLayout" class="detail-body-layout" :class="[`preview-layout-${previewLayout}`, { 'is-side-by-side': sideBySide }]">
            <!-- 竖向媒体在大屏与信息并排，其余内容使用适合各自类型的紧凑布局。 -->
            <div class="preview-section">
                <div ref="previewContent" class="preview-content" :class="{ 'is-loading': previewLoading, 'is-ready': mediaReady }" :aria-busy="previewLoading">
                    <Transition name="preview-loading">
                        <div v-if="previewLoading && visible" class="preview-skeleton" aria-hidden="true"></div>
                    </Transition>
                    <video v-if="isVideo && !previewFailed" :key="`video:${fileLink}`" :src="fileLink" autoplay muted loop playsinline class="video-preview" @loadedmetadata="handleMediaLoad" @loadeddata="handleMediaReady" @error="handleMediaError" @click="openImageLink"></video>
                    <audio v-else-if="isAudio && !previewFailed" :key="`audio:${fileLink}`" :src="fileLink" controls autoplay class="audio-preview" @loadeddata="handleMediaReady" @error="handleMediaError"></audio>
                    <el-image
                        v-else-if="isImage && !previewFailed"
                        :key="`image:${fileLink}`"
                        :src="fileLink"
                        :alt="file.metadata?.Description || file.metadata?.FileName || file.name"
                        :preview-src-list="[fileLink]"
                        :preview-teleported="true"
                        hide-on-click-modal
                        fit="contain"
                        class="image-preview"
                        @load="handleMediaLoad"
                        @error="handleMediaError"
                    >
                        <template #placeholder><span></span></template>
                    </el-image>
                    <template v-else>
                        <font-awesome-icon icon="file" class="file-icon-detail"></font-awesome-icon>
                        <div class="file-preview-summary">
                            <span class="file-preview-name">{{ file?.metadata?.FileName || file?.name }}</span>
                            <span class="file-preview-type">{{ file?.metadata?.FileType || $t('fileDetail.unknown') }}</span>
                        </div>
                    </template>
                </div>
            </div>
            <!-- 列数切换会复用单元格；禁用标签的独立进出动画，避免旧标签残留占位。 -->
            <el-descriptions border :column="descColumn" class="file-detail-metadata">
                <el-descriptions-item :label="$t('fileDetail.fileNameLabel')">
                    <el-input v-if="isEditing" v-model="editForm.FileName" size="small" :placeholder="$t('fileDetail.fileNamePlaceholder')"></el-input>
                    <span v-else>{{ file?.metadata?.FileName || file?.name }}</span>
                </el-descriptions-item>
                <el-descriptions-item :label="$t('fileDetail.fileType')">
                    <el-input v-if="isEditing" v-model="editForm.FileType" size="small" :placeholder="$t('fileDetail.fileTypePlaceholder')"></el-input>
                    <span v-else>{{ file?.metadata?.FileType || $t('fileDetail.unknown') }}</span>
                </el-descriptions-item>
                <el-descriptions-item :label="$t('fileDetail.fileSizeLabel')">{{ fileSizeDisplay }}</el-descriptions-item>
                <el-descriptions-item :label="$t('fileDetail.imageDimensions')">
                    <div v-if="imageDimensions" class="image-dimensions">
                        <span>{{ file?.metadata?.Width }} × {{ file?.metadata?.Height }}</span>
                        <el-tag disable-transitions size="small" type="info" style="display: inline-flex; align-items: center; justify-content: center;">{{ orientationIcon }}</el-tag>
                    </div>
                    <span v-else style="color: var(--el-text-color-secondary);">{{ $t('fileDetail.noDimensions') }}</span>
                </el-descriptions-item>
                <el-descriptions-item :label="$t('fileDetail.uploadTimeLabel')">{{ uploadTime }}</el-descriptions-item>
                <el-descriptions-item v-if="expirySupported" :label="$t('fileExpiry.expiresAt')">
                    <div class="expiry-field">
                        <span v-if="fileExpired" class="expiry-expired">{{ expiresAtDisplay }} · {{ $t('fileExpiry.expiredWaiting') }}</span>
                        <el-date-picker
                            v-else-if="expiryEditing"
                            v-model="expiryDraft"
                            type="datetime"
                            size="small"
                            value-format="x"
                            :placeholder="$t('fileExpiry.pickTime')"
                            :disabled-date="isPastDate"
                            :clearable="false"
                            :disabled="metadataSaving"
                            class="expiry-picker"
                            @change="saveExpiry"
                        />
                        <span v-else :class="{ 'expiry-never': !fileExpiresAt }">{{ expiresAtDisplay }}</span>
                        <template v-if="!fileExpired">
                            <el-button v-if="!expiryEditing" size="small" class="expiry-change" :disabled="metadataSaving" @click="startExpiryEdit">{{ $t('fileExpiry.change') }}</el-button>
                            <el-button v-else size="small" class="expiry-cancel" @click="resetExpiryEdit">{{ $t('fileDetail.cancel') }}</el-button>
                            <el-button v-if="fileExpiresAt && !expiryEditing" size="small" class="expiry-forever" :disabled="metadataSaving" @click="saveExpiry(null)">{{ $t('fileExpiry.setForever') }}</el-button>
                        </template>
                    </div>
                </el-descriptions-item>
                <el-descriptions-item :label="$t('fileDetail.channelTypeAndName')">
                    <el-tag disable-transitions size="small" type="info" style="margin-right: 6px;">{{ file?.metadata?.Channel || $t('fileDetail.unknown') }}</el-tag>
                    <span>{{ file?.metadata?.ChannelName || '-' }}</span>
                </el-descriptions-item>
                <el-descriptions-item :label="$t('fileDetail.accessStatusAndReview')">
                    <el-tag disable-transitions size="small" :type="accessTagType" style="margin-right: 6px;">{{ accessType }}</el-tag>
                    <span>{{ file?.metadata?.Label || $t('fileDetail.noTags') }}</span>
                </el-descriptions-item>
                <el-descriptions-item v-if="file?.metadata?.UploadIP" :label="$t('fileDetail.uploadIP')">
                    {{ file.metadata.UploadIP }}
                </el-descriptions-item>
                <el-descriptions-item v-if="file?.metadata?.UploadAddress && file.metadata.UploadAddress !== '未知'" :label="$t('fileDetail.uploadAddressLabel')">
                    {{ file.metadata.UploadAddress }}
                </el-descriptions-item>
                <el-descriptions-item :label="$t('fileDetail.fileTags')">
                    <div v-if="file?.metadata?.Tags && file?.metadata?.Tags.length > 0" style="display: flex; flex-wrap: wrap; gap: 5px;">
                        <el-tag v-for="tag in file?.metadata?.Tags" :key="tag" disable-transitions size="small">{{ tag }}</el-tag>
                    </div>
                    <span v-else style="color: var(--el-text-color-secondary);">{{ $t('fileDetail.noTags') }}</span>
                </el-descriptions-item>
                <el-descriptions-item v-if="isImage && (isEditing || file.metadata?.Description)"
                    :label="$t('sysAI.description')" :span="descColumn">
                    <el-input v-if="isEditing" v-model="editForm.Description" type="textarea" :disabled="editSaving"
                        :autosize="{ minRows: 2, maxRows: 5 }" :placeholder="$t('fileDetail.descriptionPlaceholder')"
                        :aria-label="$t('sysAI.description')" :maxlength="descriptionLimit" show-word-limit />
                    <span v-else>{{ file.metadata.Description }}</span>
                </el-descriptions-item>
            </el-descriptions>
        </div>
        <ImageTextDialog v-if="imageTask" :file="file" :feature="imageTask" :saving="editSaving" :description-limit="descriptionLimit"
            @save="saveMetadata" @close="imageTask = ''" />
        <!-- 重命名弹窗 -->
        <el-dialog
            v-model="showRenameDialog"
            :title="$t('fileDetail.renameTitle')"
            :width="dialogWidth"
            append-to-body
        >
            <el-form @submit.prevent="submitRename">
                <el-form-item :label="$t('fileDetail.renameLabel')" :error="renameValidation.error">
                    <el-input
                        v-model="renameForm.newFileId"
                        :placeholder="$t('fileDetail.renamePlaceholder')"
                        @input="validateRenameInput"
                        clearable
                    ></el-input>
                </el-form-item>
            </el-form>
            <template #footer>
                <el-button @click="closeRenameDialog()">{{ $t('fileDetail.renameCancel') }}</el-button>
                <el-button type="primary" @click="submitRename()" :loading="renameSaving" :disabled="!renameValidation.valid">{{ $t('fileDetail.renameConfirm') }}</el-button>
            </template>
        </el-dialog>
    </el-dialog>
</template>

<script>
import ImageTextDialog from './ImageTextDialog.vue';
import { apiJSON, aiErrorText, supportsImageAnalysis } from '@/utils/ai';
import { useExpiryClock } from '@/utils/dashboard/useExpiryClock';
import { toast } from '@/utils/toast';
import { useWindowSize } from '@vueuse/core';
import { requireOk, showRequestError } from '@/utils/requestError';
import fetchWithAuth from '@/utils/fetchWithAuth';
import { validateFileId } from '@/utils/fileIdValidator';
import { isImageFile, isVideoFile, isAudioFile } from '@/utils/mimeTypes';
import {
    LINK_FORMATS, LINK_CONTENT_LABELS, getAvailableLinkContents, getLinkContentGroup,
    getPreferredLinkContent, getFileDescription, buildManagementFileLinks
} from '@/utils/dashboard/fileLinks';
import { createDetailPreviewMotion } from '@/utils/dashboard/detailPreviewMotion';
import { formatExpiresAt, getExpiresAt, isExpired, isFileExpirySupported } from '@/utils/fileExpiry';

export default {
    name: 'FileDetailDialog',
    components: { ImageTextDialog },
    setup() {
        const { width: viewportWidth } = useWindowSize();
        const detailMotion = createDetailPreviewMotion();
        return { viewportWidth, detailMotion, expiryNow: useExpiryClock() };
    },
    props: {
        modelValue: { type: Boolean, default: false },
        file: { type: Object, default: null },
        fileLink: { type: String, default: '' },
        rootUrl: { type: String, default: '' },
        defaultFormat: { type: String, default: 'originUrl' },
        contentPreferences: { type: Object, default: () => ({}) },
        descriptionPreference: { type: String, default: 'title' }
    },
    emits: ['update:modelValue', 'download', 'tagManagement', 'block', 'white', 'delete', 'metadataUpdated', 'fileRenamed'],
    watch: {
        visible(val) {
            this.dialogOpened = false;
            this.detailMotion.cancel();
            this.contentOverride = null;
            this.descriptionOverride = null;
            if (val) {
                this.activeFormat = this.defaultFormat;
                // 同一媒体重开时保留已知尺寸；缓存图片不会保证再次触发 load。
                if (this.previewFailed) this.mediaReady = false;
                this.previewFailed = false;
                this.resetDetailView();
            }
            if (!val) {
                this.isEditing = false;
                this.imageTask = '';
                this.resetExpiryEdit();
            }
        },
        'file.name'() {
            this.isEditing = false;
            this.imageTask = '';
            if (this.visible && this.dialogOpened) this.loadImageFeatures();
            // 切换文件时放弃上一个文件的有效期编辑，进行中的保存结果不再影响当前文件
            this.resetExpiryEdit();
            this.resetPreview();
            this.contentOverride = null;
            this.descriptionOverride = null;
            this.activeFormat = this.defaultFormat;
            if (this.visible) this.resetDetailView();
        },
        fileLink() { this.resetPreview(); },
        layoutState() {
            const layout = this.$refs.detailLayout;
            if (!this.visible || !this.dialogOpened || !layout) return;
            const snapshot = this.detailMotion.capture(layout);
            this.$nextTick(() => { if (this.visible) this.detailMotion.play(layout, snapshot); });
        },
        defaultFormat(format) { this.activeFormat = format; },
        descriptionPreference() { this.descriptionOverride = null; },
        contentPreferences: {
            handler() { this.contentOverride = null; },
            deep: true
        }
    },
    data() {
        return {
            contentOverride: null,
            descriptionOverride: null,
            previewFailed: false,
            mediaReady: false,
            dialogOpened: false,
            loadedMediaSize: null,
            activeFormat: this.defaultFormat,
            isEditing: false,
            imageFeatures: null,
            imageTask: '',
            editForm: {
                Description: '',
                FileName: '',
                FileType: ''
            },
            expiryEditing: false,
            expiryDraft: null,
            // 正在保存 metadata（名称/类型或有效期）的文件 ID。两种保存都由后端整体写回 metadata，
            // 同一文件并发时后写的会覆盖先写的，所以按文件共用一把锁；取消编辑或切换文件不会释放。
            // 值为保存类型（'fields' 名称/类型，'expiry' 有效期）
            metadataSavingIds: {},
            expiryRequestId: 0, // 每次保存、切换文件或关闭弹窗递增，用于判断返回时弹窗是否仍在编辑同一次保存
            showRenameDialog: false,
            renameForm: {
                newFileId: ''
            },
            renameValidation: {
                valid: true,
                error: ''
            },
            renameSaving: false
        }
    },
    computed: {
        descriptionLimit() {
            return this.imageFeatures?.maxDescriptionLength ?? 50;
        },
        tools() {
            const tools = [];
            if (this.canAnalyze && this.imageFeatures?.description) {
                tools.push({ id: 'description', label: 'generateDescription', icon: 'image', disabled: this.metadataSaving });
            }
            if (this.canAnalyze && this.imageFeatures?.ocr) {
                tools.push({ id: 'ocr', label: 'ocr', icon: 'file-alt' });
            }
            tools.push(
                { id: 'tagManagement', label: 'tags', icon: 'tags', divided: tools.length > 0 },
                { id: 'rename', label: 'rename', icon: 'i-cursor' },
                { id: 'block', label: 'blacklist', icon: 'ban', divided: true },
                { id: 'white', label: 'whitelist', icon: 'shield-alt' }
            );
            return tools;
        },
        activeTab: {
            get() {
                if (this.selectedContent === 'tgId') return 'tgId';
                return LINK_FORMATS.includes(this.activeFormat) ? this.activeFormat : 'originUrl';
            },
            set(format) {
                if (LINK_FORMATS.includes(format)) this.activeFormat = format;
            }
        },
        availableContents() {
            return getAvailableLinkContents(this.file);
        },
        selectedContent: {
            get() {
                return this.availableContents.includes(this.contentOverride)
                    ? this.contentOverride : getPreferredLinkContent(this.file, this.contentPreferences);
            },
            set(content) { this.contentOverride = content; }
        },
        hasDescription() {
            return Boolean(getFileDescription(this.file));
        },
        selectedDescription: {
            get() {
                if (!this.hasDescription) return 'title';
                return this.descriptionOverride ?? this.descriptionPreference;
            },
            set(value) { this.descriptionOverride = value; }
        },
        contentFallback() {
            const preferred = this.contentPreferences[getLinkContentGroup(this.file?.metadata)];
            return this.contentOverride === null && preferred && !this.availableContents.includes(preferred);
        },
        linkEntries() {
            const { urls, content } = buildManagementFileLinks(this.file, this.rootUrl, this.selectedContent, this.selectedDescription);
            if (content === 'tgId') return [{ key: 'tgId', label: this.contentLabel('tgId'), value: urls.tgId }];
            const labels = { originUrl: this.$t('settings.rawLink'), mdUrl: 'Markdown', htmlUrl: 'HTML', bbUrl: 'BBCode' };
            return LINK_FORMATS.map(key => ({ key, label: labels[key], value: urls[key] || '' }));
        },
        visible: {
            get() { return this.modelValue; },
            set(val) { this.$emit('update:modelValue', val); }
        },
        dialogWidth() {
            if (this.viewportWidth <= 768) return '95%';
            return this.viewportWidth >= 1024 && (this.isImage || this.isVideo) ? 'min(1080px, 94vw)' : 'min(900px, 94vw)';
        },
        descColumn() {
            return this.viewportWidth <= 768 || this.sideBySide ? 1 : 2;
        },
        previewLayout() {
            if (this.previewFailed) return 'file';
            if (this.isAudio) return 'audio';
            if (!this.isImage && !this.isVideo) return 'file';
            const size = this.loadedMediaSize || this.file?.metadata;
            return Number(size?.Height) > 0 && Number(size?.Width) > 0 && Number(size.Height) > Number(size.Width)
                ? 'portrait' : 'landscape';
        },
        sideBySide() {
            return this.viewportWidth >= 1024 && this.previewLayout === 'portrait';
        },
        previewLoading() {
            return !this.previewFailed && !this.mediaReady && (this.isImage || this.isVideo || this.isAudio);
        },
        layoutState() {
            return `${this.sideBySide}:${this.previewLayout}:${this.previewLoading}`;
        },
        isVideo() {
            return isVideoFile(this.file);
        },
        isAudio() {
            return isAudioFile(this.file);
        },
        isImage() {
            return isImageFile(this.file);
        },
        canAnalyze() {
            return !this.fileExpired && supportsImageAnalysis(this.file);
        },
        // 当前文件是否有进行中的 metadata 保存
        metadataSaving() {
            return Boolean(this.file && this.metadataSavingIds[this.file.name]);
        },
        // 当前文件是否正在保存名称/类型
        editSaving() {
            return Boolean(this.file && this.metadataSavingIds[this.file.name] === 'fields');
        },
        // 后端不支持有效期时不显示该行，避免向不支持 ExpiresAt 的接口提交修改
        expirySupported() {
            return isFileExpirySupported(this.$store?.getters?.userConfig);
        },
        fileExpiresAt() {
            return getExpiresAt(this.file?.metadata);
        },
        // 已到期的文件访问即返回 404，后端也不再允许修改，等待清理
        fileExpired() {
            return isExpired(this.fileExpiresAt, this.expiryNow);
        },
        expiresAtDisplay() {
            return this.fileExpiresAt === null
                ? this.$t('fileExpiry.never')
                : formatExpiresAt(this.fileExpiresAt, this.$i18n?.locale);
        },
        uploadTime() {
            if (this.file?.metadata?.TimeStamp) {
                return new Date(this.file.metadata.TimeStamp).toLocaleString();
            }
            return this.$t('fileDetail.unknown');
        },
        accessType() {
            const listType = this.file?.metadata?.ListType;
            const label = this.file?.metadata?.Label;
            if (listType === 'White') return this.$t('fileDetail.accessNormalWhitelist');
            if (listType === 'Block') return this.$t('fileDetail.accessBlockedBlacklist');
            if (label === 'adult') return this.$t('fileDetail.accessBlockedReview');
            return this.$t('fileDetail.accessNormal');
        },
        accessTagType() {
            const listType = this.file?.metadata?.ListType;
            const label = this.file?.metadata?.Label;
            if (listType === 'White') return 'success';
            if (listType === 'Block') return 'danger';
            if (label === 'adult') return 'danger';
            return 'success';
        },
        imageDimensions() {
            const width = this.file?.metadata?.Width;
            const height = this.file?.metadata?.Height;
            if (width && height) return true;
            return null;
        },
        orientationIcon() {
            const width = this.file?.metadata?.Width;
            const height = this.file?.metadata?.Height;
            if (!width || !height) return '';
            const ratio = width / height;
            if (ratio > 1.1) return this.$t('fileDetail.orientationLandscape');
            if (ratio < 0.9) return this.$t('fileDetail.orientationPortrait');
            return this.$t('fileDetail.orientationSquare');
        },
        fileSizeDisplay() {
            const sizeBytes = this.file?.metadata?.FileSizeBytes;
            const sizeMB = this.file?.metadata?.FileSize;
            if (sizeBytes) {
                // 根据大小选择合适的单位
                if (sizeBytes < 1024) {
                    return `${sizeBytes} B`;
                } else if (sizeBytes < 1024 * 1024) {
                    return `${(sizeBytes / 1024).toFixed(2)} KB`;
                } else {
                    return `${(sizeBytes / 1024 / 1024).toFixed(2)} MB`;
                }
            } else if (sizeMB) {
                return `${sizeMB} MB`;
            }
            return this.$t('fileDetail.unknown');
        }
    },
    beforeUnmount() {
        this.detailMotion.cancel();
    },
    methods: {
        handleDetailOpened() {
            this.dialogOpened = true;
            this.loadImageFeatures();
            return this.resetDetailView();
        },
        resetDetailView() {
            return this.$nextTick(() => {
                // 仅复位当前详情内容区，避免影响文件列表及嵌套弹窗的滚动。
                const body = this.$refs.detailStart?.closest('.el-dialog__body');
                if (body) {
                    body.scrollTop = 0;
                    body.scrollLeft = 0;
                }
                // 打开过渡结束后也读取现有节点，恢复缓存图片或视频的真实方向。
                const media = this.$refs.previewContent?.querySelector('.image-preview img, .video-preview, .audio-preview');
                if (media) this.handleMediaLoad({ target: media });
            });
        },
        resetPreview() {
            this.detailMotion.cancel();
            this.previewFailed = false;
            this.mediaReady = false;
            this.loadedMediaSize = null;
        },
        handleMediaLoad(event) {
            const media = event.target;
            // 切换文件后，忽略已移出当前预览容器的旧媒体回调。
            if (this.$refs.previewContent && !this.$refs.previewContent.contains(media)) return;
            const Width = media.naturalWidth || media.videoWidth;
            const Height = media.naturalHeight || media.videoHeight;
            if (Width > 0 && Height > 0) this.loadedMediaSize = { Width, Height };
            if (media.naturalWidth > 0 || media.readyState >= 2) this.mediaReady = true;
        },
        handleMediaReady(event) {
            if (this.$refs.previewContent && !this.$refs.previewContent.contains(event.target)) return;
            this.mediaReady = true;
        },
        handleMediaError(event) {
            if (this.$refs.previewContent && !this.$refs.previewContent.contains(event.target)) return;
            this.mediaReady = false;
            this.previewFailed = true;
        },
        runTool(command) {
            if (command === 'description' || command === 'ocr') this.imageTask = command;
            else if (command === 'rename') this.openRenameDialog();
            else this.$emit(command);
        },
        contentLabel(content) {
            if (content === 'originUrl' && this.file?.metadata?.Channel === 'External') return this.$t('settings.externalLink');
            return this.$t(LINK_CONTENT_LABELS[content]);
        },
        handleVideoClick(e) {
            const video = e.target;
            if (video.paused) video.play();
            else video.pause();
        },
        handleUrlClick(e) {
            const input = e.target;
            input.select();
            navigator.clipboard.writeText(input.value).then(() => {
                toast.success(this.$t('fileDetail.linkCopied'));
            });
        },
        openImageLink() {
            if (this.fileLink) {
                window.open(this.fileLink, '_blank');
            }
        },
        async loadImageFeatures() {
            if (this.imageFeatures || !this.isImage || this.fileExpired) return;
            try {
                this.imageFeatures = await apiJSON('/api/manage/ai/images');
            } catch {
                // 功能开关读取失败时仍可浏览和编辑文件，下次打开详情时重试。
            }
        },
        startEdit() {
            this.editForm.Description = this.file?.metadata?.Description || '';
            this.editForm.FileName = this.file?.metadata?.FileName || '';
            this.editForm.FileType = this.file?.metadata?.FileType || '';
            this.isEditing = true;
        },
        cancelEdit() {
            this.isEditing = false;
        },
        async saveMetadata(generated) {
            const fileId = this.file.name;
            if (this.metadataSavingIds[fileId]) return;
            const fields = generated || { FileName: this.editForm.FileName, FileType: this.editForm.FileType };
            if (!generated && this.isImage && this.editForm.Description !== (this.file.metadata?.Description || '')) {
                fields.Description = this.editForm.Description;
            }
            this.metadataSavingIds[fileId] = 'fields';
            try {
                const path = fileId.split('/').map(encodeURIComponent).join('/');
                const response = await fetchWithAuth(`/api/manage/metadata/${path}`, {
                    method: 'PATCH',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify(fields)
                });

                requireOk(response, { allowBusinessErrors: true });
                if (response.ok) {
                    const data = await response.json();
                    // 返回时如果已切换到其他文件，只同步列表数据并在提示中注明文件，不改动当前文件的编辑状态
                    const isCurrent = this.file?.name === fileId;
                    toast.success(isCurrent ? this.$t('fileDetail.metadataSaved') : `${fileId}: ${this.$t('fileDetail.metadataSaved')}`);
                    if (isCurrent) {
                        this.isEditing = false;
                        this.imageTask = '';
                    }
                    this.$emit('metadataUpdated', fileId, data.metadata);
                } else {
                    const error = await response.json().catch(() => ({}));
                    if (error.error?.code) throw new Error(aiErrorText(error.error, this.$t, this.$te));
                    throw new Error(error.message || this.$t('fileDetail.metadataSaveFailed'));
                }
            } catch (error) {
                console.error('Error saving metadata:', error);
                showRequestError(toast, error, error.message || this.$t('fileDetail.metadataSaveFailed'));
            } finally {
                delete this.metadataSavingIds[fileId];
            }
        },
        isPastDate(date) {
            const startOfToday = new Date();
            startOfToday.setHours(0, 0, 0, 0);
            return date.getTime() < startOfToday.getTime();
        },
        startExpiryEdit() {
            this.expiryDraft = this.fileExpiresAt;
            this.expiryEditing = true;
        },
        resetExpiryEdit() {
            this.expiryEditing = false;
            this.expiryDraft = null;
            this.expiryRequestId++;
        },
        // value 为毫秒时间戳，null 表示改为永久
        async saveExpiry(value) {
            const expiresAt = value === null ? null : Number(value);
            if (expiresAt !== null && !(expiresAt > Date.now())) {
                toast.error(this.$t('fileExpiry.mustBeFuture'));
                return;
            }
            // 请求发出时固定文件 ID；返回时如果已切换到其他文件，只同步列表数据并在提示中注明文件，不改动当前弹窗
            const fileId = this.file.name;
            // 同一文件同一时间只保存一次，结果按顺序生效；保存期间日期选择器和按钮被禁用
            if (this.metadataSavingIds[fileId]) return;
            const requestId = ++this.expiryRequestId;
            const isCurrent = () => requestId === this.expiryRequestId && this.file?.name === fileId;
            this.metadataSavingIds[fileId] = 'expiry';
            try {
                const response = await fetchWithAuth(`/api/manage/metadata/${fileId}`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ ExpiresAt: expiresAt })
                });
                requireOk(response, { allowBusinessErrors: true });
                if (!response.ok) {
                    const error = await response.json().catch(() => ({}));
                    throw new Error(response.status === 409
                        ? this.$t('fileExpiry.expiredWaiting')
                        : (error.message || this.$t('fileExpiry.updateFailed')));
                }
                const data = await response.json();
                this.$emit('metadataUpdated', fileId, data.metadata);
                toast.success(isCurrent() ? this.$t('fileExpiry.updated') : `${fileId}: ${this.$t('fileExpiry.updated')}`);
                if (isCurrent()) {
                    this.expiryEditing = false;
                }
            } catch (error) {
                const message = error.message || this.$t('fileExpiry.updateFailed');
                showRequestError(toast, error, isCurrent() ? message : `${fileId}: ${message}`);
            } finally {
                delete this.metadataSavingIds[fileId];
            }
        },
        openRenameDialog() {
            this.renameForm.newFileId = this.file?.name || '';
            this.renameValidation = { valid: true, error: '' };
            this.showRenameDialog = true;
        },
        closeRenameDialog() {
            this.showRenameDialog = false;
            this.renameForm.newFileId = '';
            this.renameValidation = { valid: true, error: '' };
        },
        validateRenameInput() {
            const result = validateFileId(this.renameForm.newFileId, this.file?.name || '');
            this.renameValidation = {
                valid: result.valid,
                error: result.error || ''
            };
        },
        async submitRename() {
            if (this.renameSaving) return;

            // Validate input first
            this.validateRenameInput();
            if (!this.renameValidation.valid) {
                return;
            }

            this.renameSaving = true;
            try {
                const oldFileId = this.file.name;
                const response = await fetchWithAuth(`/api/manage/rename/${oldFileId}`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({ newFileId: this.renameForm.newFileId })
                });

                requireOk(response, { allowBusinessErrors: true });
                if (response.ok) {
                    const data = await response.json();
                    toast.success(this.$t('fileDetail.renameSuccess'));
                    this.showRenameDialog = false;
                    this.$emit('fileRenamed', oldFileId, this.renameForm.newFileId, data.metadata);
                } else if (response.status === 409) {
                    // Conflict — target File_ID already exists
                    this.renameValidation = {
                        valid: false,
                        error: this.$t('fileDetail.renameConflict')
                    };
                } else {
                    const error = await response.json().catch(() => ({}));
                    throw new Error(error.message || this.$t('fileDetail.renameFailed'));
                }
            } catch (error) {
                console.error('Error renaming file:', error);
                showRequestError(toast, error, error.message || this.$t('fileDetail.renameFailed'));
            } finally {
                this.renameSaving = false;
            }
        }
    }
}
</script>

<style scoped>
.link-section {
    margin-bottom: 16px;
}
.link-pickers {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 32px;
    margin-top: 12px;
}
.link-content-picker {
    display: flex;
    align-items: flex-start;
    gap: 12px;
    min-width: 0;
}
.link-content-picker :deep(.el-radio-group) {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 16px;
}
.link-content-picker :deep(.el-radio) {
    margin-right: 0;
    height: auto;
    min-height: 32px;
    white-space: normal;
}
.link-label {
    flex-shrink: 0;
    text-align: left;
    line-height: 32px;
    font-size: 13px;
    color: var(--el-text-color-regular);
}
.link-content-hint {
    color: var(--el-text-color-secondary);
    font-size: 12px;
    line-height: 1.6;
}
.detail-actions,
.detail-shortcuts {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 6px;
}
.detail-actions { margin-bottom: 8px; }
.detail-actions .el-dropdown { margin-right: auto; }
.detail-actions .el-button { margin-left: 0; border-radius: 8px; }
.toolbox-trigger { padding-inline: 10px; }
.toolbox-trigger .toolbox-arrow {
    margin-left: 8px;
    font-size: 10px;
    transition: transform 180ms ease;
}
.toolbox-trigger[aria-expanded="true"] .toolbox-arrow { transform: rotate(180deg); }
.tool-icon {
    width: 16px;
    margin-right: 10px;
    color: var(--el-text-color-secondary);
}
.detail-shortcuts .el-button {
    width: 34px;
    height: 34px;
    padding: 0;
    font-size: 15px;
}
.detail-body-layout {
    --detail-content-radius: 12px;
    position: relative;
    display: grid;
    gap: 16px;
    align-items: start;
    align-content: start;
    min-width: 0;
    overflow-anchor: none;
}
.detail-body-layout > * {
    min-width: 0;
    box-sizing: border-box;
}
.is-layout-animating > * {
    overflow: hidden;
    will-change: transform, width, height;
}
.detail-body-layout.is-side-by-side {
    grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.25fr);
    gap: 20px;
}
.video-preview {
    width: 100%;
    max-height: min(380px, 45vh);
    border-radius: var(--detail-content-radius);
    cursor: pointer;
    object-fit: contain;
}
.audio-preview {
    width: 100%;
    min-width: 0;
    border-radius: var(--detail-content-radius);
}
.image-preview {
    width: auto;
    height: auto;
    max-width: 100%;
    max-height: min(380px, 45vh);
    border-radius: var(--detail-content-radius);
    cursor: pointer;
}
.image-preview :deep(img) {
    max-width: 100%;
    max-height: min(380px, 45vh);
    object-fit: contain;
    border-radius: inherit;
}
.file-icon-detail {
    flex-shrink: 0;
    font-size: 36px;
    color: var(--el-text-color-secondary);
}
.preview-section {
    display: flex;
    justify-content: center;
    padding: 12px;
    background: var(--el-fill-color-light);
    border: 1px solid var(--el-border-color-lighter);
    border-radius: var(--detail-content-radius);
    min-height: 0;
}
.preview-content {
    position: relative;
    display: flex;
    justify-content: center;
    align-items: center;
    width: 100%;
    min-width: 0;
}
/* Reserve space while media loads; keep the media mounted beneath the skeleton. */
.preview-content.is-loading {
    min-height: min(280px, 36vh);
}
.is-side-by-side .preview-content.is-loading {
    min-height: min(480px, 55vh);
}
.preview-layout-audio .preview-content.is-loading {
    min-height: 54px;
}
.preview-content.is-loading > .image-preview,
.preview-content.is-loading > .video-preview,
.preview-content.is-loading > .audio-preview {
    /* Decoding must not change the skeleton's size before the layout is captured. */
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
}
.preview-skeleton {
    position: absolute;
    inset: 0;
    z-index: 1;
    overflow: hidden;
    border-radius: var(--detail-content-radius);
    background: var(--el-fill-color);
    pointer-events: none;
}
.preview-skeleton::after {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(100deg, transparent 15%, var(--el-fill-color-extra-light) 50%, transparent 85%);
    transform: translateX(-100%);
    animation: preview-shimmer 1.5s ease-in-out infinite;
}
@keyframes preview-shimmer {
    to { transform: translateX(100%); }
}
.preview-content > .image-preview,
.preview-content > .video-preview,
.preview-content > .audio-preview {
    opacity: 0;
    transition: opacity 180ms ease;
}
.preview-content.is-ready > .image-preview,
.preview-content.is-ready > .video-preview,
.preview-content.is-ready > .audio-preview {
    opacity: 1;
}
.preview-loading-leave-active {
    transition: opacity 180ms ease;
}
.preview-loading-leave-to {
    opacity: 0;
}
.is-side-by-side .preview-section {
    align-self: stretch;
}
.is-side-by-side .image-preview,
.is-side-by-side .image-preview :deep(img),
.is-side-by-side .video-preview {
    max-height: min(560px, 62vh);
}
.preview-layout-file .preview-content {
    justify-content: flex-start;
    gap: 14px;
}
.file-preview-summary {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
}
.file-preview-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--el-text-color-primary);
}
.file-preview-type {
    color: var(--el-text-color-secondary);
    font-size: 12px;
    overflow-wrap: anywhere;
}
:deep(.el-descriptions__content) {
    word-break: break-all;
    word-wrap: break-word;
}
:deep(.el-descriptions__content .el-tag) {
    vertical-align: middle;
}
:deep(.el-descriptions__content .el-tag + span) {
    vertical-align: middle;
}
:deep(.el-descriptions__label) {
    width: 120px !important;
    min-width: 100px !important;
    max-width: 120px !important;
}
:deep(.el-descriptions__body table) {
    table-layout: fixed;
}
.file-detail-metadata {
    border: 1px solid var(--el-border-color-lighter);
    border-radius: var(--detail-content-radius);
    overflow: hidden;
    background: var(--el-bg-color);
    box-shadow: 0 2px 10px rgb(0 0 0 / 4%);
}
.file-detail-metadata :deep(.el-descriptions__body .el-descriptions__table) {
    border-collapse: separate;
    border-spacing: 0;
}
/* Override the component's full bordered-cell selector so each divider is drawn once. */
.file-detail-metadata :deep(.el-descriptions__body .el-descriptions__table.is-bordered .el-descriptions__cell) {
    padding: 12px 14px;
    border: 0;
    border-right: 1px solid var(--el-border-color-lighter);
    border-bottom: 1px solid var(--el-border-color-lighter);
    font-size: 13px;
    line-height: 1.7;
    overflow-wrap: anywhere;
}
.file-detail-metadata :deep(.el-descriptions__body .el-descriptions__table.is-bordered tr > .el-descriptions__cell:last-child) {
    border-right: 0;
}
.file-detail-metadata :deep(.el-descriptions__body .el-descriptions__table.is-bordered tr:last-child > .el-descriptions__cell) {
    border-bottom: 0;
}
.file-detail-metadata :deep(.el-descriptions__label) {
    color: var(--el-text-color-secondary);
    background: var(--el-fill-color-light);
    font-weight: 500;
}
.file-detail-metadata :deep(.el-descriptions__content) {
    color: var(--el-text-color-primary);
    background: transparent;
}
.file-detail-metadata :deep(.el-tag) {
    max-width: 100%;
    height: auto;
    min-height: 20px;
    border-radius: 6px;
    white-space: normal;
    text-align: left;
}
.file-detail-metadata :deep(.el-tag__content) {
    white-space: normal;
    overflow-wrap: anywhere;
}
.expiry-field {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
}
.expiry-field .expiry-never,
.expiry-field .expiry-expired {
    color: var(--el-text-color-secondary);
}
.expiry-field .expiry-picker {
    width: 200px;
}
/* 间距由 gap 控制，去掉 Element Plus 相邻按钮的左边距，窄屏换行时才能对齐 */
.expiry-field .el-button + .el-button {
    margin-left: 0;
}
.image-dimensions {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
}
.image-dimensions > span {
    white-space: nowrap;
}
@media (max-width: 768px) {
    .detail-body-layout {
        --detail-content-radius: 10px;
    }
    .image-preview,
    .image-preview :deep(img),
    .video-preview {
        max-height: 300px;
    }
    .detail-shortcuts { gap: 2px; }
    .file-detail-metadata :deep(.el-descriptions__body .el-descriptions__table.is-bordered .el-descriptions__cell) {
        padding: 10px 12px;
    }
}
@media (max-width: 540px) {
    .link-pickers {
        display: grid;
        grid-template-columns: max-content minmax(0, 1fr);
        gap: 8px 10px;
    }
    .link-content-picker {
        display: contents;
    }
    .link-content-picker :deep(.el-radio-group) {
        column-gap: 8px;
    }
    .link-content-picker :deep(.el-radio__label) {
        padding-left: 5px;
    }
}
@media (max-width: 480px) {
    .link-section :deep(.el-tabs__item) {
        padding-inline: clamp(4px, 5vw - 12px, 12px);
        font-size: 13px;
    }
    .file-detail-metadata :deep(.el-descriptions__label) {
        width: 100px !important;
    }
}
@media (prefers-reduced-motion: reduce) {
    .toolbox-trigger .toolbox-arrow,
    .preview-content > .image-preview,
    .preview-content > .video-preview,
    .preview-content > .audio-preview,
    .preview-loading-leave-active {
        transition: none;
    }
    .preview-skeleton::after {
        animation: none;
    }
}
</style>
