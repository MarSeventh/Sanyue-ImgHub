<template>
    <div class="container">
        <el-container direction="vertical">
            <AdminHeader active-tab="dashboard" show-link-format @link-format="showUrlDialog = true">
                <template #search>
                    <div class="search-area">
                        <div class="search-card" :class="{ 'is-settings-open': searchSettingsOpen }">
                            <el-input ref="searchInput" v-model="tempSearch" size="small" :placeholder="$t('dashboard.searchPlaceholder')" @keyup.enter="handleSearch">
                                <template #suffix>
                                    <el-tooltip
                                        ref="searchSettingsPopup"
                                        :trigger="isMobileViewport() ? [] : 'hover'"
                                        placement="bottom-start"
                                        effect="light"
                                        popper-class="el-dropdown__popper search-settings-popper"
                                        :popper-style="{ padding: '0' }"
                                        :focus-on-target="false"
                                        :focus-on-show="false"
                                        persistent
                                        :show-after="150"
                                        :hide-after="150"
                                        @before-show="searchSettingsOpen = true"
                                        @hide="searchSettingsOpen = false"
                                    >
                                        <template #default>
                                            <button
                                                type="button"
                                                class="search-icon-trigger"
                                                :aria-label="$t('dashboard.searchPlaceholder')"
                                                @mousedown.prevent
                                                @pointerdown="handleSearchIconPointerDown"
                                                @pointermove="handleSearchIconPointerMove"
                                                @pointerup="cancelSearchIconPress"
                                                @pointercancel="cancelSearchIconPress"
                                                @pointerleave="cancelSearchIconPress"
                                                @contextmenu.prevent
                                                @click="handleSearchIconClick"
                                            >
                                                <font-awesome-icon icon="search" class="search-icon" />
                                            </button>
                                        </template>
                                        <template #content>
                                            <div class="el-dropdown-menu modern-dropdown-menu search-result-menu" role="group" :aria-label="$t('dashboard.searchResultDisplay')" @mousedown.prevent>
                                                <div class="search-result-settings-title">{{ $t('dashboard.searchResultDisplay') }}</div>
                                                <button type="button" class="el-dropdown-menu__item search-result-option" :aria-pressed="searchResultDisplay === 'folders'" @click="selectSearchResultDisplay('folders')">
                                                    <font-awesome-icon icon="folder-open" class="search-result-option-icon" />
                                                    <span>{{ $t('dashboard.searchResultFolders') }}</span>
                                                    <font-awesome-icon v-if="searchResultDisplay === 'folders'" icon="check" class="search-result-option-check" />
                                                </button>
                                                <button type="button" class="el-dropdown-menu__item search-result-option" :aria-pressed="searchResultDisplay === 'expanded'" @click="selectSearchResultDisplay('expanded')">
                                                    <font-awesome-icon icon="list" class="search-result-option-icon" />
                                                    <span>{{ $t('dashboard.searchResultExpanded') }}</span>
                                                    <font-awesome-icon v-if="searchResultDisplay === 'expanded'" icon="check" class="search-result-option-check" />
                                                </button>
                                            </div>
                                        </template>
                                    </el-tooltip>
                                </template>
                            </el-input>
                        </div>
                        <FilterDropdown
                            v-model:filters="filters"
                            :channelNameOptions="channelNameOptions"
                            @change="handleFilterChange"
                        />
                    </div>
                </template>
            </AdminHeader>
            <el-main class="main-container" data-entry="up" :class="{ 'has-batch-toolbar': selectedFiles.length > 0 }">
            <!-- 目录导航 -->
            <div class="breadcrumb-container">
                <DashboardCheckbox
                    :checked="selectPage"
                    :indeterminate="selectedPageFiles && !selectPage"
                    variant="breadcrumb"
                    @click="handleSelectPage"
                />
                <div
                    class="breadcrumb-view-toggle"
                    :class="{ 'is-list': viewMode === 'list' }"
                    role="group"
                >
                    <button
                        class="breadcrumb-view-button"
                        :class="{ 'is-active': viewMode === 'card' }"
                        type="button"
                        :title="$t('dashboard.cardView')"
                        :aria-pressed="viewMode === 'card'"
                        @click="setViewMode('card')"
                    >
                        <font-awesome-icon icon="th-large" class="breadcrumb-view-icon"></font-awesome-icon>
                    </button>
                    <button
                        class="breadcrumb-view-button"
                        :class="{ 'is-active': viewMode === 'list' }"
                        type="button"
                        :title="$t('dashboard.listView')"
                        :aria-pressed="viewMode === 'list'"
                        @click="setViewMode('list')"
                    >
                        <font-awesome-icon icon="list" class="breadcrumb-view-icon"></font-awesome-icon>
                    </button>
                </div>
                <el-dropdown
                    trigger="click"
                    class="breadcrumb-sort-dropdown"
                    @command="setSortField"
                >
                    <button
                        class="breadcrumb-sort-button"
                        type="button"
                        :title="sortLabel"
                    >
                        <svg class="breadcrumb-sort-icon" viewBox="0 0 30 18" aria-hidden="true">
                            <g v-if="sortField === 'time'" class="sort-field-glyph">
                                <circle cx="7.5" cy="9" r="5.5" />
                                <path d="M7.5 5.5V9L10 10.5" />
                            </g>
                            <g v-else-if="sortField === 'size'" class="sort-field-glyph">
                                <path d="M2 4H13M2 9H10M2 14H7" />
                            </g>
                            <g v-else-if="sortField === 'rawName'" class="sort-field-glyph">
                                <path d="M5.5 3L4 15M11 3L9.5 15M2.5 7H13M2 11H12.5" />
                            </g>
                            <g v-else class="sort-field-glyph">
                                <path d="M2.5 14L7.5 3L12.5 14M4.3 10H10.7" />
                            </g>
                            <path
                                v-if="sortOrder === 'asc'"
                                class="sort-order-glyph"
                                d="M23 13.5V4.5M19 8.5L23 4.5L27 8.5"
                            />
                            <path
                                v-else
                                class="sort-order-glyph"
                                d="M23 4.5V13.5M19 9.5L23 13.5L27 9.5"
                            />
                        </svg>
                    </button>
                    <template #dropdown>
                        <el-dropdown-menu class="sort-dropdown-menu">
                            <div class="sort-order-wrapper">
                                <el-radio-group v-model="sortOrder" size="small" @change="setSortOrder">
                                    <el-radio-button label="asc">{{ $t('dashboard.sortAsc') }}</el-radio-button>
                                    <el-radio-button label="desc">{{ $t('dashboard.sortDesc') }}</el-radio-button>
                                </el-radio-group>
                            </div>

                            <el-divider class="sort-divider" />

                            <el-dropdown-item command="time" :class="{ 'is-selected': sortField === 'time' }">
                                <span>{{ $t('dashboard.sortByTime') }}</span>
                                <font-awesome-icon v-if="sortField === 'time'" icon="check" class="sort-field-check" />
                            </el-dropdown-item>
                            <el-dropdown-item command="size" :class="{ 'is-selected': sortField === 'size' }">
                                <span>{{ $t('dashboard.sortBySize') }}</span>
                                <font-awesome-icon v-if="sortField === 'size'" icon="check" class="sort-field-check" />
                            </el-dropdown-item>
                            <el-dropdown-item command="rawName" :class="{ 'is-selected': sortField === 'rawName' }">
                                <span>{{ $t('dashboard.sortByRawName') }}</span>
                                <font-awesome-icon v-if="sortField === 'rawName'" icon="check" class="sort-field-check" />
                            </el-dropdown-item>
                            <el-dropdown-item command="fileName" :class="{ 'is-selected': sortField === 'fileName' }">
                                <span>{{ $t('dashboard.sortByFileName') }}</span>
                                <font-awesome-icon v-if="sortField === 'fileName'" icon="check" class="sort-field-check" />
                            </el-dropdown-item>
                        </el-dropdown-menu>
                    </template>
                </el-dropdown>
                <!-- 移动端目录按钮 -->
                <div class="mobile-directory-trigger" @click="showMobileDirectoryDrawer = true">
                    <font-awesome-icon icon="folder-open" class="mobile-directory-icon"/>
                    <span class="mobile-directory-path">{{ currentPath && currentPath.split('/').filter(Boolean).length > 0 ? currentPath.split('/').filter(Boolean).pop() : $t('dashboard.rootDirectory') }}</span>
                    <font-awesome-icon icon="chevron-down" class="mobile-directory-arrow"/>
                </div>
                <!-- 桌面端面包屑 -->
                <div class="breadcrumb desktop-only">
                    <el-breadcrumb separator="/">
                        <el-breadcrumb-item @click="navigateToFolder('')">
                            <font-awesome-icon icon="home" class="breadcrumb-home-icon"/>
                        </el-breadcrumb-item>
                        <el-breadcrumb-item 
                            v-for="(folder, index) in currentPath.split('/').filter(Boolean)" 
                            :key="index"
                            @click="navigateToFolder(currentPath.split('/').filter(Boolean).slice(0, index + 1).join('/'))">
                            {{ folder }}
                        </el-breadcrumb-item>
                    </el-breadcrumb>
                </div>
                <span class="stats-badge" :title="$t('dashboard.totalFiles', { count: $data.Number })">
                    <font-awesome-icon icon="database" class="stats-badge-icon"/>
                    {{ Number }}
                </span>
            </div>
            
            <!-- 卡片视图 -->
            <div
                v-if="viewMode === 'card'"
                class="content"
                :class="{ 'is-drag-selecting': isDragging }"
                ref="cardContainerRef"
                @touchstart.passive="handlePageSwipeStart"
                @touchend.passive="handlePageSwipeEnd"
                @touchcancel.passive="resetPageSwipe"
            >
                <!-- 加载骨架屏 -->
                <SkeletonLoader v-if="loading" type="card" :count="pageSize" />
                <!-- 空状态 -->
                <div v-else-if="paginatedTableData.length === 0" class="empty-state">
                    <font-awesome-icon icon="folder-open" class="empty-icon" />
                    <p class="empty-text">{{ hasSearchOrFilter ? $t('dashboard.noMatchingFiles') : $t('dashboard.currentDirEmpty') }}</p>
                    <p class="empty-hint">{{ hasSearchOrFilter ? $t('dashboard.adjustSearchHint') : $t('dashboard.uploadHint') }}</p>
                </div>
                <!-- 文件夹和文件列表 -->
                <template v-else v-for="(item, index) in paginatedTableData" :key="`${item.isFolder ? 'folder' : 'file'}:${item.name}`">
                    <!-- 文件夹卡片 -->
                    <FolderCard 
                        v-if="isFolder(item)"
                        :name="item.name"
                        v-model:selected="item.selected"
                        :showActions="!isSearchMode"
                        :disableTooltip="disableTooltip"
                        @enter="enterFolder(item.name)"
                        @copy="handleFolderCopy(item.name)"
                        @move="handleMove(item)"
                        @delete="handleDelete(item)"
                        @touchstart="handleFolderTouchStart(item, index)"
                        @touchend="handleTouchEnd"
                        @touchmove="handleTouchEnd"
                    />
                    <!-- 文件卡片 -->
                    <FileCard 
                        v-else
                        :item="item"
                        v-model:selected="item.selected"
                        :fileLink="getFileLink(item.name)"
                        :previewSrcList="item.previewSrcList"
                        :disableTooltip="disableTooltip"
                        @detail="openDetailDialog(index, item.name)"
                        @copy="handleCopy(index, item.name)"
                        @move="handleMove(item)"
                        @delete="handleDelete(item)"
                        @download="handleDownload(item.name)"
                        @touchstart="handleTouchStart(item, index)"
                        @touchend="handleTouchEnd"
                        @touchmove="handleTouchEnd"
                    />
                </template>
            </div>
            <!-- 列表视图 -->
            <div
                v-else
                class="list-view"
                :class="{ 'is-drag-selecting': isDragging }"
                ref="listContainerRef"
                @touchstart.passive="handlePageSwipeStart"
                @touchend.passive="handlePageSwipeEnd"
                @touchcancel.passive="resetPageSwipe"
            >
                <div class="list-header">
                    <div class="list-col list-col-checkbox">
                        <el-checkbox
                            :model-value="isSelectAll"
                            :indeterminate="isIndeterminate"
                            @click.stop
                            @change="handleSelectAllPage"
                        />
                    </div>
                    <div class="list-col list-col-preview">{{ $t('dashboard.preview') }}</div>
                    <div class="list-col list-col-name">{{ $t('dashboard.fileName') }}</div>
                    <div class="list-col list-col-tags">{{ $t('dashboard.tags') }}</div>
                    <div class="list-col list-col-channel">{{ $t('dashboard.channelType') }}</div>
                    <div class="list-col list-col-channel-name">{{ $t('dashboard.channelNameCol') }}</div>
                    <div class="list-col list-col-address">{{ $t('dashboard.uploadAddress') }}</div>
                    <div class="list-col list-col-size">{{ $t('dashboard.fileSize') }}</div>
                    <div class="list-col list-col-date">{{ $t('dashboard.uploadTime') }}</div>
                    <div class="list-col list-col-actions">{{ $t('dashboard.actions') }}</div>
                </div>
                <!-- 列表骨架屏 -->
                <SkeletonLoader v-if="loading" type="list" :count="pageSize" />
                <!-- 空状态 -->
                <div v-else-if="paginatedTableData.length === 0" class="empty-state list-empty">
                    <font-awesome-icon icon="folder-open" class="empty-icon" />
                    <p class="empty-text">{{ hasSearchOrFilter ? $t('dashboard.noMatchingFiles') : $t('dashboard.currentDirEmpty') }}</p>
                    <p class="empty-hint">{{ hasSearchOrFilter ? $t('dashboard.adjustSearchHint') : $t('dashboard.uploadHint') }}</p>
                </div>
                <!-- 实际数据 -->
                <template v-else>
                    <FileListItem
                        v-for="(item, index) in paginatedTableData"
                        :key="`${item.isFolder ? 'folder' : 'file'}:${item.name}`"
                        :item="item"
                        v-model:selected="item.selected"
                        :fileLink="getFileLink(item.name)"
                        @enter="enterFolder(item.name)"
                        @detail="openDetailDialog(index, item.name)"
                        @copy="handleCopy(index, item.name)"
                        @folderCopy="handleFolderCopy(item.name)"
                        @move="handleMove(item)"
                        @delete="handleDelete(item)"
                        @download="handleDownload(item.name)"
                        @touchstart="isFolder(item) ? handleFolderTouchStart(item, index) : handleTouchStart(item, index)"
                        @touchend="handleTouchEnd"
                        @touchmove="handleTouchEnd"
                    />
                </template>
            </div>
            
            <DragSelectionOverlay v-if="isDragging" :rect="selectionRect" />

            <div class="pagination-container">
                <div class="pagination-center">
                    <el-pagination
                        background
                        layout="prev, pager, next"
                        :total="filteredTableData.length"
                        :page-size="pageSize"
                        :current-page="currentPage"
                        :pager-count="pagerCount"
                        @current-change="handlePageChange">
                    </el-pagination>
                    <el-button 
                        type="primary" 
                        @click="refreshFileList" 
                        class="refresh-btn">
                        <font-awesome-icon icon="sync" :class="{ 'fa-spin': refreshLoading }"/>
                    </el-button>
                    <el-button
                        v-if="currentPage === Math.ceil(filteredTableData.length / pageSize)" 
                        type="primary" 
                        @click="loadMoreData" 
                        :loading="loading" 
                        class="load-more">
                        {{ $t('dashboard.loadMore') }}
                    </el-button>
                </div>
                <div class="pagination-right">
                    <span class="page-total">{{ $t('dashboard.totalPages', { count: realTotalPages }) }}</span>
                    <div class="page-jump">
                        <span>{{ $t('dashboard.jumpTo') }}</span>
                        <el-input 
                            v-model="jumpPage" 
                            size="small" 
                            class="jump-input"
                            @keyup.enter="handleJumpPage"
                        />
                        <el-button size="small" type="primary" @click="handleJumpPage" class="jump-btn">GO</el-button>
                    </div>
                </div>
            </div>
            </el-main>
        </el-container>
        <BatchActionBar
            :selected-count="selectedFiles.length"
            @action="handleBatchAction"
            @clear="clearSelection"
        />
        <!-- 文件详情弹窗 -->
        <FileDetailDialog
            v-model="showdetailDialog"
            :file="detailFile"
            :fileLink="getFileLink(detailFile?.name)"
            :root-url="rootUrl"
            :default-format="defaultUrlFormat"
            :content-preferences="defaultUrlContents"
            @download="handleDownload(detailFile?.name)"
            @tagManagement="handleTagManagement(detailFile?.name)"
            @block="handleBlock(detailFile?.name)"
            @white="handleWhite(detailFile?.name)"
            @delete="handleDetailDelete(detailFile?.name)"
            @metadataUpdated="handleMetadataUpdated"
            @fileRenamed="handleFileRenamed"
        />
        <el-dialog :title="$t('dashboard.linkFormat')" v-model="showUrlDialog" :width="dialogWidth" :show-close="false" class="settings-dialog settings-dialog-scope">
            <div class="dialog-section">
                <div class="section-header">
                    <span class="section-title">{{ $t('settings.copyFormatPreference') }}</span>
                    <el-tooltip placement="top" effect="light">
                        <template #content>
                            <div class="link-preference-tooltip" v-html="$t('settings.copyFormatTooltip')"></div>
                        </template>
                        <font-awesome-icon icon="question-circle" class="section-help-icon"/>
                    </el-tooltip>
                </div>
                <div class="section-content">
                    <el-radio-group v-model="defaultUrlFormat" class="radio-card-group grid-2x2">
                        <el-radio label="originUrl" class="radio-card">
                            <font-awesome-icon icon="link" class="radio-icon"/>
                            <span>{{ $t('settings.rawLink') }}</span>
                        </el-radio>
                        <el-radio label="mdUrl" class="radio-card">
                            <font-awesome-icon icon="code" class="radio-icon"/>
                            <span>Markdown</span>
                        </el-radio>
                        <el-radio label="htmlUrl" class="radio-card">
                            <font-awesome-icon icon="code-branch" class="radio-icon"/>
                            <span>HTML</span>
                        </el-radio>
                        <el-radio label="bbUrl" class="radio-card">
                            <font-awesome-icon icon="quote-right" class="radio-icon"/>
                            <span>BBCode</span>
                        </el-radio>
                    </el-radio-group>
                </div>
            </div>

            <div class="dialog-section">
                <div class="section-header">
                    <span class="section-title">{{ $t('settings.contentPreference') }}</span>
                    <el-tooltip placement="top" effect="light">
                        <template #content>
                            <div class="link-preference-tooltip" v-html="$t('settings.contentPreferenceTooltip')"></div>
                        </template>
                        <font-awesome-icon icon="question-circle" class="section-help-icon"/>
                    </el-tooltip>
                </div>
                <div class="section-content">
                    <div v-for="group in linkContentGroups" :key="group.key" class="link-content-setting">
                        <span class="setting-label">{{ group.label }}</span>
                        <el-radio-group v-model="defaultUrlContents[group.key]" class="link-content-options">
                            <el-radio v-for="content in group.contents" :key="content" :label="content">
                                {{ $t(linkContentLabels[content]) }}
                            </el-radio>
                        </el-radio-group>
                    </div>
                    <div class="link-custom-setting">
                        <div class="link-setting-header">
                            <span class="setting-label">{{ $t('settings.customLink') }}</span>
                            <el-tooltip placement="top" effect="light">
                                <template #content>
                                    <div class="link-preference-tooltip" v-html="$t('settings.customContentTooltip')"></div>
                                </template>
                                <font-awesome-icon icon="question-circle" class="inline-help-icon"/>
                            </el-tooltip>
                        </div>
                        <div v-if="userConfig?.urlPrefix" class="default-url-prefix">
                            <span>{{ $t('settings.currentDefaultUrlPrefix') }}</span>
                            <el-input
                                :model-value="userConfig.urlPrefix"
                                :title="userConfig.urlPrefix"
                                :aria-label="$t('settings.currentDefaultUrlPrefix')"
                                readonly
                                size="small"
                            />
                        </div>
                        <div class="setting-item">
                            <span class="setting-label">{{ $t('settings.enableCustom') }}</span>
                            <el-switch v-model="useCustomUrl" active-value="true" inactive-value="false" />
                        </div>
                        <div class="setting-item" v-if="useCustomUrl === 'true'">
                            <span class="setting-label">{{ $t('settings.customPrefix') }}</span>
                            <el-input v-model="customUrlPrefix" :placeholder="$t('settings.customPrefixPlaceholder')" class="setting-input"/>
                        </div>
                    </div>
                </div>
            </div>

            <div class="dialog-action">
                <el-button type="primary" @click="showUrlDialog = false" class="confirm-btn">{{ $t('settings.confirm') }}</el-button>
            </div>
        </el-dialog>

        <!-- Tag Management Dialog -->
        <TagManagementDialog
            v-model="showTagDialog"
            :fileId="currentTagFile"
            :fileMetadata="tagFileMetadata"
            @tagsUpdated="handleTagsUpdated"
        />

        <!-- Batch Tag Management Dialog -->
        <BatchTagDialog
            v-model="showBatchTagDialog"
            :selectedFiles="selectedFiles"
            @tagsUpdated="handleBatchTagsUpdated"
        />
        <!-- 移动端操作菜单 -->
        <MobileActionSheet
            v-model="showMobileActionModal"
            :title="mobileActionIsFolder ? getFolderName(mobileActionFile?.name || '') : (mobileActionFile?.metadata?.FileName || getFileName(mobileActionFile?.name || ''))"
            :isFolder="mobileActionIsFolder"
            @action="handleMobileAction"
        />
        <!-- 移动端目录抽屉 -->
        <MobileDirectoryDrawer
            v-model="showMobileDirectoryDrawer"
            :currentPath="currentPath"
            @navigate="navigateToFolder"
            @goBack="handleGoBack"
        />
        <el-dialog v-model="showOperationReport" :title="operationReport?.title" width="min(480px, 92vw)"
            class="settings-dialog settings-dialog-scope" destroy-on-close>
            <div class="operation-report" v-if="operationReport">
                <div v-if="operationReport.completed || operationReport.failed.length" class="operation-counts">
                    <span v-if="operationReport.completed">{{ operationReport.summary }}</span>
                    <span v-if="operationReport.failed.length">{{ $t('dashboard.failedFiles', { count: operationReport.failed.length }) }}</span>
                </div>
                <span v-if="operationReport.interrupted">{{ operationReport.interrupted }}</span>
                <span v-if="operationReport.indexPending">{{ $t('dashboard.indexWriteFailed') }}</span>
                <span v-if="operationReport.cleanupPending">{{ $t('dashboard.sourceCleanupFailed') }}</span>
                <span v-if="operationReport.missing">{{ $t('dashboard.alreadyMissing', { count: operationReport.missing }) }}</span>
                <template v-if="operationReport.failed.length">
                    <el-scrollbar max-height="36vh">
                        <div v-for="item in operationReport.failed" :key="item.fileId" class="operation-failure">
                            <span>{{ item.fileId }}</span>
                            <small>{{ fileOperationError(item.code || item.error) }}</small>
                        </div>
                    </el-scrollbar>
                </template>
                <div class="dialog-action">
                    <el-button @click="showOperationReport = false">{{ $t('common.close') }}</el-button>
                    <el-button v-if="operationReport.retry.length" type="primary" @click="retryFileOperation">
                        {{ $t('dashboard.retryFiles', { count: operationReport.retry.length }) }}
                    </el-button>
                </div>
            </div>
        </el-dialog>
        <!-- 移动文件对话框 -->
        <MoveFileDialog
            v-model="showMoveDialog"
            :current-directory="currentPath"
            :is-batch-move="isBatchMove"
            :initial-path="moveTargetPath"
            @confirm="confirmMove"
        />
    </div>
</template>

<script>
import { mapGetters } from 'vuex';
import JSZip from 'jszip';
import AdminHeader from '@/components/dashboard/AdminHeader.vue';
import TagManagementDialog from '@/components/dashboard/TagManagementDialog.vue';
import BatchTagDialog from '@/components/dashboard/BatchTagDialog.vue';
import SkeletonLoader from '@/components/dashboard/SkeletonLoader.vue';
import FileCard from '@/components/dashboard/FileCard.vue';
import FolderCard from '@/components/dashboard/FolderCard.vue';
import MoveFileDialog from '@/components/dashboard/MoveFileDialog.vue';
import FileOperationProgress from '@/components/dashboard/FileOperationProgress.vue';
import FileListItem from '@/components/dashboard/FileListItem.vue';
import FileDetailDialog from '@/components/dashboard/FileDetailDialog.vue';
import DragSelectionOverlay from '@/components/dashboard/DragSelectionOverlay.vue';
import BatchActionBar from '@/components/dashboard/BatchActionBar.vue';
import MobileActionSheet from '@/components/dashboard/MobileActionSheet.vue';
import MobileDirectoryDrawer from '@/components/dashboard/MobileDirectoryDrawer.vue';
import DashboardCheckbox from '@/components/dashboard/DashboardCheckbox.vue';
import FilterDropdown from '@/components/dashboard/FilterDropdown.vue';
import LanguageSwitcher from '@/components/LanguageSwitcher.vue';
import { fileManager } from '@/utils/fileManager';
import { runFileOperation } from '@/utils/dashboard/fileOperations';
import { requireOk, requestErrorMessage, showRequestError } from '@/utils/requestError';
import fetchWithAuth from '@/utils/fetchWithAuth';
import { validateFolderPath } from '@/utils/pathValidator';
import backgroundManager from '@/mixins/backgroundManager';
import { h, reactive, ref } from 'vue';
import { Delete, FolderOpened } from '@element-plus/icons-vue';
import { useWindowSize } from '@vueuse/core';
import { useDragSelect } from '@/utils/dashboard/useDragSelect.js';
import { isImageFile, isVideoFile, isAudioFile } from '@/utils/mimeTypes';
import { LINK_CONTENT_GROUPS, LINK_CONTENT_LABELS, loadLinkPreferences, getManagementCopyLink } from '@/utils/dashboard/fileLinks';

const SORT_FIELDS = ['time', 'size', 'rawName', 'fileName'];
const SORT_ORDERS = ['asc', 'desc'];
const SEARCH_RESULT_DISPLAYS = ['folders', 'expanded'];

function getStoredOption(key, validValues, fallback) {
    try {
        const value = localStorage.getItem(key);
        return validValues.includes(value) ? value : fallback;
    } catch {
        return fallback;
    }
}

export default {
name: 'AdminDashBoard',
mixins: [backgroundManager],
data() {
    const linkPreferences = loadLinkPreferences(localStorage);
    return {
        Number: 0,
        directFileCount: 0, // 当前目录直接子文件数量
        directFolderCount: 0, // 当前目录直接子文件夹数量
        showLogoutButton: false,
        tableData: [],
        tempSearch: '',
        search: '',
        searchKeywords: '', // Keywords only (without tag filters) for backend search
        searchIncludeTags: '', // 包含的标签，逗号分隔
        searchExcludeTags: '', // 排除的标签，逗号分隔
        isSearchMode: false,
        searchResultDisplay: getStoredOption('searchResultDisplay', SEARCH_RESULT_DISPLAYS, 'expanded'),
        searchSettingsOpen: false,
        searchIconPressTimer: null,
        searchIconPressStart: null,
        searchIconLongPressed: false,
        currentPage: 1,
        pageSize: 15,
        selectedFiles: [],
        sortField: getStoredOption('sortField', SORT_FIELDS, 'time'),
        sortOrder: getStoredOption('sortOrder', SORT_ORDERS, 'desc'),
        isUploading: false,
        showdetailDialog: false,
        detailFile: null,
        defaultUrlFormat: linkPreferences.format,
        defaultUrlContents: linkPreferences.contents,
        linkContentGroups: LINK_CONTENT_GROUPS,
        linkContentLabels: LINK_CONTENT_LABELS,
        showUrlDialog: false,
        useCustomUrl: 'false', // 是否启用自定义链接
        customUrlPrefix: '', // 自定义链接前缀
        loading: false, // 加载状态
        currentPath: '', // 当前文件夹路径
        refreshLoading: false,
        showTagDialog: false, // 标签管理对话框
        showBatchTagDialog: false, // 批量标签管理对话框
        currentTagFile: '', // 当前标签管理的文件
        viewMode: 'card', // 视图模式：card 或 list
        showMobileActionModal: false, // 移动端操作模态框
        mobileActionFile: null, // 当前移动端操作的文件
        mobileActionIndex: -1, // 当前移动端操作的文件索引
        mobileActionIsFolder: false, // 是否为文件夹操作
        longPressTimer: null, // 长按计时器
        showMobileDirectoryDrawer: false, // 移动端目录抽屉
        jumpPage: '', // 跳转页码输入
        // 筛选相关状态（数组形式支持多选）
        filters: {
            accessStatus: [], // 访问状态: 'normal'(正常), 'blocked'(已屏蔽)
            listType: [],     // 黑白名单: 'White', 'Block', 'None'
            label: [],         // 审查结果: 'normal', 'teen', 'adult'
            fileType: [],      // 文件类型: 'image', 'video', 'audio', 'other'
            channel: [],       // 渠道类型: 'TelegramNew', 'CloudflareR2', 'S3', 'Discord', 'HuggingFace', 'WebDAV', 'External'
            channelName: []    // 渠道名称: 动态获取
        },
        channelNameOptions: [], // 动态从文件列表中提取
        // 移动文件对话框相关状态
        showMoveDialog: false, // 移动文件对话框
        moveTargetPath: '/', // 移动目标路径
        moveItems: [],
        operationController: null,
        refreshController: null,
        operationReport: null,
        showOperationReport: false,
        isBatchMove: false, // 是否为批量移动
        pageSwipeStartX: null,
        pageSwipeStartY: null,
        pageSwipeStartTime: 0
    }
},
components: {
    AdminHeader,
    TagManagementDialog,
    BatchTagDialog,
    SkeletonLoader,
    FileCard,
    FolderCard,
    FileListItem,
    FileDetailDialog,
    BatchActionBar,
    DragSelectionOverlay,
    MobileActionSheet,
    MobileDirectoryDrawer,
    DashboardCheckbox,
    FilterDropdown,
    MoveFileDialog,
    LanguageSwitcher
},
setup() {
    const { width: viewportWidth } = useWindowSize();
    const cardContainerRef = ref(null);
    const listContainerRef = ref(null);
    const viewModeRef = ref('card');
    const itemsRef = ref([]);

    const { isDragging, selectionRect } = useDragSelect({
        modes: {
            card: { containerRef: cardContainerRef, itemSelector: '.img-card' },
            list: { containerRef: listContainerRef, itemSelector: '.list-item' },
        },
        viewMode: viewModeRef,
        items: itemsRef,
    });

    return {
        viewportWidth,
        cardContainerRef,
        listContainerRef,
        viewModeRef,
        itemsRef,
        isDragging,
        selectionRect,
    };
},
computed: {
    tagFileMetadata() { return this.tableData.find(file => file.name === this.currentTagFile)?.metadata || {}; },
    ...mapGetters(['adminUrlSettings', 'userConfig']),
    filteredTableData() {
        return this.tableData;
    },
    totalPages() {
        return Math.ceil(this.filteredTableData.length / this.pageSize) || 1;
    },
    // 展开结果按递归文件总数分页，目录模式按直接子项分页。
    realTotalPages() {
        const total = this.recursiveSearchResults ? this.Number : this.directFolderCount + this.directFileCount;
        return Math.ceil(total / this.pageSize) || 1;
    },
    // 计算当前激活的筛选条件数量（数组形式）
    activeFilterCount() {
        return Object.values(this.filters).reduce((count, arr) => count + (Array.isArray(arr) ? arr.length : 0), 0);
    },
    // 判断是否处于搜索或筛选模式
    hasSearchOrFilter() {
        return this.isSearchMode || this.activeFilterCount > 0;
    },
    recursiveSearchResults() {
        return this.hasSearchOrFilter && this.searchResultDisplay === 'expanded';
    },
    paginatedTableData() {
        const sortedData = this.sortData(this.filteredTableData);
        const start = (this.currentPage - 1) * this.pageSize;
        const end = start + this.pageSize;
        let data = sortedData.slice(start, end);
        // 增加previewSrcList属性，用于预览图片
        const fullList = data.filter(file => this.isImage(file)).map(file => this.getFileLink(file.name));
        data.forEach(file => {
            if (this.isImage(file)) {
                // 重新排序，索引大于等于当前索引的元素在前，否则在后
                file.previewSrcList = fullList.slice(fullList.indexOf(this.getFileLink(file.name))).concat(fullList.slice(0, fullList.indexOf(this.getFileLink(file.name))));
            }
        });
        // 增加channelTag属性，用于显示渠道信息
        data.forEach(file => {
            if (file.metadata?.Channel === 'TelegramNew' || file.metadata?.Channel === 'Telegram') {
                file.channelTag = 'TG';
            } else if (file.metadata?.Channel === 'CloudflareR2') {
                file.channelTag = 'R2';
            } else if (file.metadata?.Channel === 'S3') {
                file.channelTag = 'S3';
            } else if (file.metadata?.Channel === 'Discord') {
                file.channelTag = 'DC';
            } else if (file.metadata?.Channel === 'HuggingFace') {
                file.channelTag = 'HF';
            } else if (file.metadata?.Channel === 'WebDAV') {
                file.channelTag = 'WD';
            } else if (file.metadata?.Channel === 'External') {
                file.channelTag = this.$t('dashboard.externalTag');
            } else {
                file.channelTag = this.$t('dashboard.unknownTag');
            }
        });
        return data;
    },
    sortLabel() {
        const labelKeys = {
            time: 'dashboard.sortByTime',
            size: 'dashboard.sortBySize',
            rawName: 'dashboard.sortByRawName',
            fileName: 'dashboard.sortByFileName'
        };
        const fieldLabel = this.$t(labelKeys[this.sortField] || labelKeys.time);
        const orderLabel = this.$t(this.sortOrder === 'desc' ? 'dashboard.sortDesc' : 'dashboard.sortAsc');
        return `${fieldLabel} · ${orderLabel}`;
    },
    dialogWidth() {
        return this.viewportWidth > 768 ? '50%' : '90%';
    },
    detailDialogWidth() {
        return window.innerWidth > 768 ? '70%' : '90%';
    },
    accessType() {
        if (this.detailFile?.metadata?.ListType === 'White') {
            return this.$t('filter.normal');
        } else if (this.detailFile?.metadata?.ListType === 'Block' || this.detailFile?.metadata?.Label === 'adult') {
            return this.$t('filter.blocked');
        } else {
            return this.$t('filter.normal');
        }
    },
    tableColumnNum() {
        return window.innerWidth > 768 ? 3 : 1;
    },
    tablePreviewSpan() {
        return window.innerWidth > 768 ? 2 : 1;
    },
    disableTooltip() {
        return window.innerWidth < 768;
    },
    selectPage() {
        // 如果当前页所有文件都被选中，则返回 true，否则返回 false
        return this.paginatedTableData.every(file => file.selected);
    },
    selectedPageFiles() {
        // 如果当前页有文件被选中，则返回 true，否则返回 false
        return this.paginatedTableData.some(file => file.selected);
    },
    selectedTableFiles() {
        return this.tableData.filter(file => file.selected);
    },
    rootUrl() {
        // 链接前缀，优先级：用户自定义 > urlPrefix > 默认
        return this.useCustomUrl === 'true' ? this.customUrlPrefix : this.userConfig?.urlPrefix || `${document.location.origin}/file/`
    },
    isSelectAll: {
        get() {
            return this.paginatedTableData.length > 0 && this.paginatedTableData.every(file => file.selected);
        },
        set(val) {
            this.paginatedTableData.forEach(file => file.selected = val);
        }
    },
    isIndeterminate() {
        const selectedCount = this.paginatedTableData.filter(file => file.selected).length;
        return selectedCount > 0 && selectedCount < this.paginatedTableData.length;
    },
    pagerCount() {
        return window.innerWidth < 768 ? 5 : 7;
    }
},
watch: {
    // Sync viewMode data property to the ref used by useDragSelect
    viewMode: {
        handler(newVal) {
            this.viewModeRef = newVal;
        },
        immediate: true
    },
    // Sync paginatedTableData computed property to the ref used by useDragSelect
    paginatedTableData: {
        handler(newVal) {
            this.itemsRef = newVal;
        },
        immediate: true
    },
    selectedTableFiles(newSelection) {
        // 只跟踪选择和列表成员变化，避免每次勾选都遍历元数据与预览数组。
        // 保留已有选择的顺序，让跨页批量操作仍按原来的选择顺序执行。
        const selectedSet = new Set(newSelection);
        const previousSelection = new Set(this.selectedFiles);
        const retainedSelection = this.selectedFiles.filter(file => selectedSet.has(file));
        const addedSelection = newSelection.filter(file => !previousSelection.has(file));
        this.selectedFiles = retainedSelection.concat(addedSelection);
    },
    defaultUrlFormat(newFormat) {
        localStorage.setItem('defaultUrlFormat', newFormat);
    },
    defaultUrlContents: {
        handler(contents) {
            localStorage.setItem('defaultUrlContents', JSON.stringify(contents));
        },
        deep: true
    },
    customUrlPrefix(val) {
        this.$store.commit('setAdminUrlSettings', { key: 'customUrlPrefix', value: val })
    },
    useCustomUrl(val) {
        this.$store.commit('setAdminUrlSettings', { key: 'useCustomUrl', value: val })
    },
    currentPath(val) {
        // 页面切换时，取消选择的内容
        this.tableData.forEach(file => file.selected = false);
    }
},
methods: {
    // 切换视图模式
    setViewMode(mode) {
        if (this.viewMode === mode) {
            return;
        }
        this.viewMode = mode;
        localStorage.setItem('viewMode', this.viewMode);
    },
    // 列表视图全选当前页
    handleSelectAllPage(val) {
        this.paginatedTableData.forEach(file => file.selected = val);
    },
    // 移动端长按开始
    handleTouchStart(item, index) {
        this.longPressTimer = setTimeout(() => {
            this.mobileActionFile = item;
            this.mobileActionIndex = index;
            this.mobileActionIsFolder = false;
            this.showMobileActionModal = true;
        }, 500); // 500ms 长按触发
    },
    // 移动端长按结束/取消
    handleTouchEnd() {
        if (this.longPressTimer) {
            clearTimeout(this.longPressTimer);
            this.longPressTimer = null;
        }
    },
    // 文件夹长按开始
    handleFolderTouchStart(item, index) {
        this.longPressTimer = setTimeout(() => {
            this.mobileActionFile = item;
            this.mobileActionIndex = index;
            this.mobileActionIsFolder = true;
            this.showMobileActionModal = true;
        }, 500);
    },
    // 处理移动端操作
    handleMobileAction(action) {
        const file = this.mobileActionFile;
        const index = this.mobileActionIndex;
        this.showMobileActionModal = false;
        
        if (!file) return;
        
        switch (action) {
            case 'detail':
                this.openDetailDialog(index, file.name);
                break;
            case 'copy':
                this.handleCopy(index, file.name);
                break;
            case 'folderCopy':
                this.handleFolderCopy(file.name);
                break;
            case 'download':
                this.handleDownload(file.name);
                break;
            case 'move':
                this.handleMove(file);
                break;
            case 'delete':
                this.handleDelete(file);
                break;
            case 'tag':
                this.handleTagManagement(file.name);
                break;
        }
    },
    // 返回上一级目录
    handleGoBack() {
        const pathParts = this.currentPath.split('/').filter(Boolean);
        if (pathParts.length > 0) {
            pathParts.pop();
            const parentPath = pathParts.join('/');
            this.navigateToFolder(parentPath);
        }
        this.showMobileDirectoryDrawer = false;
    },
    // 获取标签颜色
    getTagColor(index) {
        const colors = [
            'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
            'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)',
            'linear-gradient(135deg, #4facfe 0%, #00f2fe 100%)',
            'linear-gradient(135deg, #43e97b 0%, #38f9d7 100%)',
            'linear-gradient(135deg, #fa709a 0%, #fee140 100%)',
            'linear-gradient(135deg, #a8edea 0%, #fed6e3 100%)'
        ];
        return colors[index % colors.length];
    },
    // 视频hover播放控制
    handleVideoHover(event, isEnter) {
        const video = event.target;
        if (isEnter) {
            video.play().catch(() => {});
        } else {
            video.pause();
            video.currentTime = 0;
        }
    },
    // 格式化文件大小
    formatFileSize(bytes) {
        if (!bytes || bytes === 0) return '-';
        bytes = Number(bytes);
        if (isNaN(bytes)) return '-';
        const units = ['B', 'KB', 'MB', 'GB', 'TB'];
        let i = 0;
        while (bytes >= 1024 && i < units.length - 1) {
            bytes /= 1024;
            i++;
        }
        return bytes.toFixed(i > 0 ? 1 : 0) + ' ' + units[i];
    },
    handleSearchIconPointerDown(event) {
        this.cancelSearchIconPress();
        this.searchIconLongPressed = false;
        if (!['touch', 'pen'].includes(event.pointerType) || event.isPrimary === false) return;
        this.searchIconPressStart = { x: event.clientX, y: event.clientY };
        this.searchIconPressTimer = setTimeout(() => {
            this.searchIconPressTimer = null;
            this.searchIconLongPressed = true;
            this.$refs.searchSettingsPopup.onOpen(event, 0);
        }, 500);
    },
    handleSearchIconPointerMove(event) {
        const start = this.searchIconPressStart;
        if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10) {
            this.searchIconLongPressed = true;
            this.cancelSearchIconPress();
        }
    },
    cancelSearchIconPress() {
        clearTimeout(this.searchIconPressTimer);
        this.searchIconPressTimer = null;
        this.searchIconPressStart = null;
    },
    handleSearchIconClick(event) {
        if (this.searchIconLongPressed) {
            event.preventDefault();
            return;
        }
        return this.handleSearch();
    },
    selectSearchResultDisplay(mode) {
        this.$refs.searchInput.focus();
        this.$refs.searchSettingsPopup.hide();
        return this.setSearchResultDisplay(mode);
    },
    setSearchResultDisplay(mode) {
        if (!SEARCH_RESULT_DISPLAYS.includes(mode) || mode === this.searchResultDisplay) return;
        this.searchResultDisplay = mode;
        try {
            localStorage.setItem('searchResultDisplay', mode);
        } catch (error) {
            console.warn('Could not save search result display preference:', error);
        }
        if (this.hasSearchOrFilter) {
            this.currentPage = 1;
            return this.refreshFileList();
        }
    },
    handleSearch() {
        this.search = this.tempSearch;
        this.isSearchMode = this.search.trim() !== '';
        this.currentPage = 1; // 重置到第一页

        // 解析搜索字符串，提取标签和关键字
        // 支持 #tag 表示包含标签，-#tag 表示排除标签
        if (this.search && this.search.trim()) {
            const includeTags = [];
            const excludeTags = [];
            
            // 匹配 -#tag 和 #tag
            let searchText = this.search;
            
            // 先匹配排除标签 -#tag
            const excludeTagRegex = /-#([\w\u4e00-\u9fa5\u3040-\u309f\u30a0-\u30ff\uac00-\ud7af\.\+\-]+)/g;
            searchText = searchText.replace(excludeTagRegex, (match, tag) => {
                excludeTags.push(tag.toLowerCase());
                return ' ';
            });
            
            // 再匹配包含标签 #tag
            const includeTagRegex = /#([\w\u4e00-\u9fa5\u3040-\u309f\u30a0-\u30ff\uac00-\ud7af\.\+\-]+)/g;
            searchText = searchText.replace(includeTagRegex, (match, tag) => {
                includeTags.push(tag.toLowerCase());
                return ' ';
            });
            
            // 清理剩余的关键字（去除多余空格）
            this.searchKeywords = searchText.replace(/\s+/g, ' ').trim();
            
            // 构建标签查询字符串
            this.searchIncludeTags = includeTags.join(',');
            this.searchExcludeTags = excludeTags.join(',');
            
            console.log('Search keywords:', this.searchKeywords);
            console.log('Include tags:', this.searchIncludeTags);
            console.log('Exclude tags:', this.searchExcludeTags);
        } else {
            this.searchKeywords = '';
            this.searchIncludeTags = '';
            this.searchExcludeTags = '';
        }

        this.refreshFileList();
    },
    // 处理筛选变化（来自 FilterDropdown 组件）
    handleFilterChange({ type, filters }) {
        this.filters = filters;
        this.currentPage = 1; // 重置到第一页
        this.refreshFileList();
    },
    // 清除所有筛选条件
    clearFilters() {
        this.filters = {
            listType: [],
            label: [],
            fileType: [],
            channel: [],
            channelName: []
        };
        this.currentPage = 1;
        this.refreshFileList();
    },
    // 从 API 获取所有渠道名称
    async extractChannelNames() {
        try {
            const response = await fetchWithAuth('/api/channels?includeDisabled=true', {
                method: 'GET'
            });

            if (response.ok) {
                const channels = await response.json();
                const channelOptions = [];

                // 类型映射（显示名称）
                const typeLabels = {
                    telegram: 'Telegram',
                    cfr2: 'Cloudflare R2',
                    s3: 'S3',
                    discord: 'Discord',
                    huggingface: 'HuggingFace',
                    webdav: 'WebDAV'
                };

                // 按类型提取渠道名称，channel.type是类型内部存储名称（可能根据版本有变化），type是类型对外名称
                Object.entries(channels).forEach(([type, channelList]) => {
                    if (Array.isArray(channelList) && channelList.length > 0) {
                        channelList.forEach(channel => {
                            if (channel.name) {
                                channelOptions.push({
                                    name: channel.name,
                                    type: channel.type,
                                    typeLabel: typeLabels[type] || type,
                                    // 使用 channel.type:channel.name 作为唯一标识
                                    value: `${channel.type}:${channel.name}`,
                                });
                            }
                        });
                    }
                });

                // 按类型和名称排序
                channelOptions.sort((a, b) => {
                    if (a.type !== b.type) {
                        return a.type.localeCompare(b.type);
                    }
                    return a.name.localeCompare(b.name);
                });

                this.channelNameOptions = channelOptions;
            }
        } catch (error) {
            console.error('Failed to fetch channel names:', error);
        }
    },
    handleDownload(key) {
        const link = document.createElement('a');
        link.href = this.getFileLink(key);
        link.download = key;
        link.click();
    },
    openDetailDialog(index, key) {
        this.detailFile = this.paginatedTableData[index];
        this.showdetailDialog = true;
    },
    handleUrlClick(event) {
        // 复制到剪贴板
        navigator.clipboard.writeText(event.target.value)
            .then(() => {
                this.$message({
                    type: 'success',
                    message: this.$t('dashboard.copySuccess')
                });
            })
            .catch(() => {
                this.$message({
                    type: 'error',
                    message: this.$t('dashboard.copyFailed')
                });
            });
    },
    handleDetailDelete(key) {
        return this.confirmDelete([{ name: key, isFolder: false }]);
    },
    handleBlock(key) {
        this.$confirm(this.$t('dashboard.blockConfirm'), this.$t('dashboard.deleteConfirmTitle'), {
            confirmButtonText: this.$t('dashboard.deleteConfirmOk'),
            cancelButtonText: this.$t('dashboard.deleteConfirmCancel'),
            type: 'warning'
        }).then(() => {
            fetchWithAuth(`/api/manage/block/${key}`, { method: 'GET' })
                .then(requireOk)
                .then(() => {
                    const fileIndex = this.tableData.findIndex(file => file.name === key);
                    if (fileIndex !== -1) {
                        this.tableData[fileIndex].metadata.ListType = 'Block';
                    }
                    this.$message.success(this.$t('dashboard.blockSuccess'));
                })
                .catch(error => showRequestError(this.$message, error, this.$t('dashboard.blockFailed')));
        }).catch(
            () => console.log('Block cancelled')
        );
    },
    handleWhite(key) {
        this.$confirm(this.$t('dashboard.whiteConfirm'), this.$t('dashboard.deleteConfirmTitle'), {
            confirmButtonText: this.$t('dashboard.deleteConfirmOk'),
            cancelButtonText: this.$t('dashboard.deleteConfirmCancel'),
            type: 'warning'
        }).then(() => {
            fetchWithAuth(`/api/manage/white/${key}`, { method: 'GET' })
                .then(requireOk)
                .then(() => {
                    const fileIndex = this.tableData.findIndex(file => file.name === key);
                    if (fileIndex !== -1) {
                        this.tableData[fileIndex].metadata.ListType = 'White';
                    }
                    this.$message.success(this.$t('dashboard.whiteSuccess'));
                })
                .catch(error => showRequestError(this.$message, error, this.$t('dashboard.whiteFailed')));
        }).catch(
            () => console.log('White cancelled')
        );
    },
    handleDelete(item) {
        return this.confirmDelete([item]);
    },
    handleBatchDelete() {
        return this.confirmDelete([...this.selectedFiles]);
    },
    operationInProgress() {
        if (!this.operationController) return false;
        this.$message.warning(this.$t('dashboard.operationInProgress'));
        return true;
    },
    async confirmDelete(items) {
        if (!items.length || this.operationInProgress()) return;
        const [first] = items;
        const message = items.length === 1
            ? this.$t(first.isFolder ? 'dashboard.deleteFolderConfirm' : 'dashboard.deleteFileConfirm', { name: first.name })
            : this.$t(items.some(item => item.isFolder) ? 'dashboard.batchDeleteConfirm' : 'dashboard.deleteFilesConfirm', { count: items.length });
        try {
            await this.$confirm(message, this.$t('dashboard.deleteConfirm'), {
                confirmButtonText: this.$t('common.delete'),
                cancelButtonText: this.$t('dashboard.deleteConfirmCancel'),
                type: 'warning'
            });
        } catch {
            return;
        }
        return this.performFileOperation('delete', items);
    },
    async performFileOperation(action, items, dist) {
        if (!items.length || this.operationInProgress()) return;
        const controller = new AbortController();
        this.operationController = controller;
        const moving = action === 'move';
        const summaryKey = moving ? 'dashboard.moveCount' : 'dashboard.deleteCount';
        const label = this.$t(moving ? 'dashboard.movingFiles' : 'dashboard.deletingFiles');
        const progress = reactive({ count: 0, total: null });
        const toast = this.$message({
            duration: 0,
            icon: moving ? FolderOpened : Delete,
            message: () => h(FileOperationProgress, { label, ...progress }),
        });
        let result;
        try {
            result = await runFileOperation(action, items, dist, (count, total) => {
                progress.count = count;
                progress.total = total;
            }, controller);
        } finally {
            toast.close();
            this.operationController = null;
        }
        if (result.interrupted?.code === 'AUTH_FAILED' || controller.signal.reason?.name === 'AbortError') return;
        if (!moving && result.completed + result.missing && items.some(item => item.name === this.detailFile?.name)) {
            this.showdetailDialog = false;
        }
        const summary = this.$t(summaryKey, { count: result.completed });
        if (!result.failed.length && !result.interrupted && !result.indexPending && !result.cleanupPending && !result.missing) {
            this.$message.success(summary);
        } else {
            const retry = result.failed.filter(item => item.retryable).map(item => ({
                name: item.fileId,
                dist: item.newFileId?.slice(0, item.newFileId.lastIndexOf('/') + 1),
                separate: item.code === 'BATCH_LIMIT',
            }));
            this.operationReport = {
                ...result, action, summary, retry, title: this.operationReportTitle(action, result),
                interrupted: result.interrupted?.name === 'TimeoutError'
                    ? this.$t('dashboard.operationTimeout')
                    : result.interrupted && requestErrorMessage(result.interrupted, this.$t('dashboard.operationInterrupted')),
            };
            this.showOperationReport = true;
        }
        // 操作期间用户可能已选中其他文件。
        items.forEach(item => { item.selected = false; });
        if (await this.refreshFileList({ preserveSelection: true })) {
            this.currentPage = Math.max(1, Math.min(this.currentPage, Math.ceil(this.filteredTableData.length / this.pageSize)));
        }
    },
    operationReportTitle(action, result) {
        if (result.interrupted) return this.$t(`dashboard.${action}Interrupted`);
        if (result.failed.length) {
            return this.$t(result.completed ? `dashboard.${action}Partial` : `dashboard.${action}Failed`);
        }
        return this.$t(`dashboard.${action}Result`);
    },
    retryFileOperation() {
        this.showOperationReport = false;
        const { action, retry } = this.operationReport;
        return this.performFileOperation(action, retry);
    },
    fileOperationError(code) {
        const reasons = ['CONFLICT', 'SAME_PATH', 'MISSING', 'UNSUPPORTED', 'INVALID_FILE', 'EMPTY',
            'STORAGE', 'FILE_CHANGED', 'VERIFY_MOVE', 'BATCH_LIMIT', 'TOO_MANY_PARTS'];
        return this.$t('dashboard.fileError.' + (reasons.includes(code) ? code : 'FAILED'));
    },
    async handleBatchCopy() {
        // 分离文件和文件夹
        const files = this.selectedFiles.filter(item => !item.isFolder);
        const folders = this.selectedFiles.filter(item => item.isFolder);
        
        // 如果有文件夹，显示加载状态
        let loading = null;
        if (folders.length > 0) {
            loading = this.$loading({
                lock: true,
                text: this.$t('dashboard.fetchingFileList')
            });
        }
        
        try {
            // 收集所有文件（包括文件夹内的文件）
            let allFiles = [...files];
            
            // 递归获取所有文件夹内的文件
            for (const folder of folders) {
                const response = await fetchWithAuth(
                    `/api/manage/list?dir=${encodeURIComponent(folder.name)}&recursive=true&count=-1`,
                    { method: 'GET' }
                );
                const data = await requireOk(response).json();
                if (data.files?.length) allFiles = allFiles.concat(data.files);
            }
            
            if (loading) loading.close();
            
            if (allFiles.length === 0) {
                this.$message.warning(this.$t('dashboard.noLinksAvailable'));
                return;
            }
            
            // 生成所有链接
            const links = allFiles.map(file => {
                return this.generateFileLink(file.name, file.metadata);
            }).filter(link => link);
            
            if (links.length === 0) {
                this.$message.warning(this.$t('dashboard.noLinksAvailable'));
                return;
            }
            
            // 复制到剪贴板
            const text = links.join('\n');
            if (navigator.clipboard) {
                await navigator.clipboard.writeText(text);
                this.$message.success(this.$t('dashboard.batchCopySuccess', { count: links.length }));
            } else {
                this.copyToClipboardFallback(text);
            }
        } catch (error) {
            if (loading) loading.close();
            console.error('Batch copy failed:', error);
            showRequestError(this.$message, error, this.$t('dashboard.batchCopyFailed'));
        }
    },
    copyToClipboardFallback(text) {
        const textarea = document.createElement('textarea');
        document.body.appendChild(textarea);
        textarea.style.position = 'fixed';
        textarea.style.clip = 'rect(0 0 0 0)';
        textarea.style.top = '10px';
        textarea.value = text;
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
        this.$message.success(this.$t('dashboard.batchCopyLinksSuccess'));
    },
    handleCopy(index, key) {
        const text = this.generateFileLink(key, this.paginatedTableData[index]?.metadata);
        if (!text) {
            this.$message.warning(this.$t('dashboard.noLinksAvailable'));
            return;
        }
        navigator.clipboard ? navigator.clipboard.writeText(text).then(() => this.$message.success(this.$t('dashboard.copyFileLinkSuccess'))) :
        this.copyToClipboardFallback(text);
    },
    async loadMoreData() {
        this.loading = true;

        try {
            // 传递标签参数和筛选参数到后端
            await fileManager.loadMoreFiles(
                this.currentPath, 
                this.searchKeywords,
                this.searchIncludeTags,
                this.searchExcludeTags,
                60,
                this.filters,
                this.recursiveSearchResults
            );
            // 获取新的文件列表后
            await this.fetchFileList({ preserveSelection: true });
        } catch (error) {
            showRequestError(this.$message, error, this.$t('dashboard.loadMoreFailed'));
        } finally {
            this.loading = false;
        }
    },
    updateStats(num, init = false) {
        if (init) {
            this.Number = num;
        } else {
            this.Number += num;
        }
    },
    setSortField(field) {
        if (!SORT_FIELDS.includes(field)) return;
        this.sortField = field;
        this.currentPage = 1;
        localStorage.setItem('sortField', field);
    },
    setSortOrder(order) {
        if (!SORT_ORDERS.includes(order)) return;
        this.sortOrder = order;
        this.currentPage = 1;
        localStorage.setItem('sortOrder', order);
    },
    sortData(data) {
        if (!Array.isArray(data)) return [];

        const folders = data.filter(file => file.isFolder);
        const files = data.filter(file => !file.isFolder);

        const getSizeInBytes = (item) => {
            const parseSize = (value) => {
                if (value === null || value === undefined || value === '') return null;
                const parsedValue = Number(value);
                return Number.isFinite(parsedValue) ? parsedValue : null;
            };
            const sizeInBytes = parseSize(item.metadata?.FileSizeBytes);
            if (sizeInBytes !== null) return sizeInBytes;

            const sizeInMegabytes = parseSize(item.metadata?.FileSize);
            if (sizeInMegabytes !== null) return sizeInMegabytes * 1024 * 1024;

            return parseSize(item.size) ?? 0;
        };

        const getValue = (item) => {
            switch (this.sortField) {
                case 'size':
                    return getSizeInBytes(item);
                case 'rawName':
                    return item.metadata?.RawName || item.name || '';
                case 'fileName':
                    return item.metadata?.FileName || item.name || '';
                case 'time':
                default:
                    return item.metadata?.TimeStamp ? new Date(item.metadata.TimeStamp).getTime() : 0;
            }
        };

        const compare = (a, b) => {
            const valA = getValue(a);
            const valB = getValue(b);

            let result = 0;
            if (typeof valA === 'string' || typeof valB === 'string') {
                result = String(valA || '').localeCompare(String(valB || ''));
            } else {
                result = valA - valB;
            }

            return this.sortOrder === 'desc' ? -result : result;
        };

        folders.sort(compare);
        files.sort(compare);

        return folders.concat(files);
    },
    handleVideoClick(event) {
        const videoElement = event.target;
        if (videoElement.requestFullscreen) {
            videoElement.requestFullscreen();
        } else if (videoElement.webkitRequestFullscreen) {
            // Safari/Old Chrome
            videoElement.webkitRequestFullscreen();
        } else if (videoElement.mozRequestFullScreen) {
            // Firefox
            videoElement.mozRequestFullScreen();
        } else if (videoElement.msRequestFullscreen) {
            // IE/Edge
            videoElement.msRequestFullscreen();
        }
    },

    handleSelectPage() {
        if (this.selectPage) {
            this.paginatedTableData.forEach(file => file.selected = false);
        } else {
            this.paginatedTableData.forEach(file => file.selected = true);
        }
    },
    clearSelection() {
        this.tableData.forEach(file => file.selected = false);
        this.selectedFiles = [];
    },
    handleBatchAction(command) {
        if (command === 'copy') {
            this.handleBatchCopy();
        } else if (command === 'delete') {
            this.handleBatchDelete();
        } else if (command === 'download') {
            this.handleBatchDownload();
        } else if (command === 'move') {
            this.handleBatchMove();
        } else if (command === 'tagManagement') {
            this.handleBatchTagManagement();
        } else if (command === 'ban') {
            this.handleBatchBlock();
        } else if (command === 'white') {
            this.handleBatchWhite();
        }
    },
    handleMove(item) {
        if (this.operationInProgress()) return;
        this.moveItems = [item];
        this.isBatchMove = false;
        this.moveTargetPath = '/';
        this.showMoveDialog = true;
    },
    handleBatchMove() {
        if (this.operationInProgress()) return;
        this.moveItems = [...this.selectedFiles];
        this.isBatchMove = true;
        this.moveTargetPath = '/';
        this.showMoveDialog = true;
    },
    confirmMove(targetPath) {
        const validation = validateFolderPath(targetPath);
        if (!validation.valid) {
            this.$message.error(validation.error);
            return;
        }
        const dist = targetPath.replace(/^\/+|\/+$/g, '');
        if (this.moveItems.some(item => item.isFolder && (dist === item.name || dist.startsWith(item.name + '/')))) {
            this.$message.warning(this.$t('dashboard.moveIntoSelf'));
            return;
        }
        if (this.moveItems.every(item => item.name.slice(0, item.name.lastIndexOf('/') + 1) === (dist ? dist + '/' : ''))) {
            this.$message.warning(this.$t('dashboard.moveTargetSameAsCurrent'));
            return;
        }
        this.showMoveDialog = false;
        return this.performFileOperation('move', this.moveItems, dist);
    },
    handleBatchBlock(){
        this.$confirm(this.$t('dashboard.batchBlockConfirm'), this.$t('dashboard.deleteConfirmTitle'), {
            confirmButtonText: this.$t('dashboard.deleteConfirmOk'),
            cancelButtonText: this.$t('dashboard.deleteConfirmCancel'),
            type: 'warning'
        }).then(() => {
            // 跳过文件夹
            const promises = this.selectedFiles.map(file => {
                if (file.isFolder) {
                    return null;
                }
                return fetchWithAuth(`/api/manage/block/${file.name}`, { method: 'GET' });
            });

            Promise.all(promises)
                .then(results => {
                    results.forEach((response, index) => {
                        if (response?.ok) {
                            const fileIndex = this.tableData.findIndex(file => file.name === this.selectedFiles[index].name);
                            if (fileIndex !== -1) {
                                this.tableData[fileIndex].metadata.ListType = 'Block';
                            }
                        }
                    });
                    results.filter(Boolean).forEach(response => requireOk(response));
                    this.$message.success(this.$t('dashboard.batchBlockSuccess'));
                })
                .catch(error => showRequestError(this.$message, error, this.$t('dashboard.batchBlockFailed')));
        }).catch(() => console.log('Batch block cancelled'));
    },
    handleBatchWhite(){
        this.$confirm(this.$t('dashboard.batchWhiteConfirm'), this.$t('dashboard.deleteConfirmTitle'), {
            confirmButtonText: this.$t('dashboard.deleteConfirmOk'),
            cancelButtonText: this.$t('dashboard.deleteConfirmCancel'),
            type: 'warning'
        }).then(() => {
            // 跳过文件夹
            const promises = this.selectedFiles.map(file => {
                if (file.isFolder) {
                    return null;
                }
                return fetchWithAuth(`/api/manage/white/${file.name}`, { method: 'GET' });
            });

            Promise.all(promises)
                .then(results => {
                    results.forEach((response, index) => {
                        if (response?.ok) {
                            const fileIndex = this.tableData.findIndex(file => file.name === this.selectedFiles[index].name);
                            if (fileIndex !== -1) {
                                this.tableData[fileIndex].metadata.ListType = 'White';
                            }
                        }
                    });
                    results.filter(Boolean).forEach(response => requireOk(response));
                    this.$message.success(this.$t('dashboard.batchWhiteSuccess'));
                })
                .catch(error => showRequestError(this.$message, error, this.$t('dashboard.batchWhiteFailed')));
        }).catch(() => console.log('Batch white cancelled'));
    },
    handleBatchDownload() {
        // 将选中文件打包成 zip 文件下载
        const zip = new JSZip();
        const folder = zip.folder('files');
        // 构造Promise数组，等待所有文件下载完成后再打包
        const fileNameCount = {}; // 用于跟踪文件名出现的次数

        const downloadPromises = this.selectedFiles.map(async file => {
            // 跳过文件夹
            if (file.isFolder) {
                return;
            }
            const response = await fetch(this.getFileLink(file.name));
            const blob = await response.blob();
            // 检查文件名是否已经存在
            let fileName = file.metadata?.FileName || file.name;
            if (fileNameCount[fileName]) {
                // 如果已经存在，则在文件名后加上编号
                const extension = fileName.substring(fileName.lastIndexOf('.'));
                const baseName = fileName.substring(0, fileName.lastIndexOf('.'));
                fileName = `${baseName}(${fileNameCount[fileName]})${extension}`;
                fileNameCount[file.name]++;
            } else {
                // 如果不存在，则初始化为1
                fileNameCount[fileName] = 1;
            }
            // 将文件添加到 zip 文件夹中
            folder.file(fileName, blob);
        });

        Promise.all(downloadPromises)
            .then(() => zip.generateAsync({ type: 'blob' }))
            .then(blob => {
                const link = document.createElement('a');
                link.href = URL.createObjectURL(blob);
                link.download = 'files.zip';
                link.click();
            });
    },
    isVideo: isVideoFile,
    isAudio: isAudioFile,
    isImage: isImageFile,
    getFileLink(filename) {
        const fileLink = process.env.NODE_ENV === 'production' ? `/file/${filename}?from=admin` : `/api/file/${filename}?from=admin`;
        return fileLink;
    },
    handlePageChange(page) {
        this.currentPage = page;
        // 到最后一页时，加载更多数据
        if (this.currentPage === Math.ceil(this.tableData.length / this.pageSize)) {
            this.loadMoreData();
        }
    },
    isMobileViewport() {
        return window.innerWidth < 768;
    },
    updateResponsivePageSize() {
        const nextPageSize = this.isMobileViewport() ? 16 : 15;
        if (this.pageSize === nextPageSize) return;
        const firstVisibleIndex = (this.currentPage - 1) * this.pageSize;
        this.pageSize = nextPageSize;
        this.currentPage = Math.min(
            Math.floor(firstVisibleIndex / nextPageSize) + 1,
            this.realTotalPages
        );
    },
    isSwipeIgnoredTarget(target) {
        return Boolean(target?.closest?.('button, a, input, textarea, select, .el-checkbox, .action-btn, .list-action-btn'));
    },
    handlePageSwipeStart(event) {
        if (!this.isMobileViewport() || this.isDragging || this.loading || this.showMobileActionModal || this.showMobileDirectoryDrawer || this.isSwipeIgnoredTarget(event.target)) {
            this.resetPageSwipe();
            return;
        }
        const touch = event.touches?.[0];
        if (!touch) return;
        this.pageSwipeStartX = touch.clientX;
        this.pageSwipeStartY = touch.clientY;
        this.pageSwipeStartTime = Date.now();
    },
    async handlePageSwipeEnd(event) {
        if (this.pageSwipeStartX === null || this.pageSwipeStartY === null) return;
        const touch = event.changedTouches?.[0];
        if (!touch) {
            this.resetPageSwipe();
            return;
        }
        const deltaX = touch.clientX - this.pageSwipeStartX;
        const deltaY = touch.clientY - this.pageSwipeStartY;
        const elapsed = Date.now() - this.pageSwipeStartTime;
        this.resetPageSwipe();

        if (elapsed > 700 || Math.abs(deltaX) < 64 || Math.abs(deltaX) < Math.abs(deltaY) * 1.35) {
            return;
        }

        const targetPage = deltaX < 0 ? this.currentPage + 1 : this.currentPage - 1;
        await this.goToSwipePage(targetPage);
    },
    resetPageSwipe() {
        this.pageSwipeStartX = null;
        this.pageSwipeStartY = null;
        this.pageSwipeStartTime = 0;
    },
    async goToSwipePage(page) {
        if (page < 1 || page > this.realTotalPages || page === this.currentPage) return;
        if (page > this.totalPages) {
            await this.loadMoreDataUntilPage(page);
            return;
        }
        this.handlePageChange(page);
    },
    // 跳转到指定页码
    handleJumpPage() {
        const page = parseInt(this.jumpPage);
        if (isNaN(page) || page < 1) {
            this.$message.warning(this.$t('dashboard.invalidPageNumber'));
            return;
        }
        if (page > this.realTotalPages) {
            this.$message.warning(this.$t('dashboard.pageExceedsMax', { max: this.realTotalPages }));
            return;
        }
        // 如果目标页超过当前已加载的页数，需要先加载更多数据
        if (page > this.totalPages) {
            this.$message.info(this.$t('dashboard.loadingData'));
            this.loadMoreDataUntilPage(page);
        } else {
            this.currentPage = page;
        }
        this.jumpPage = '';
    },
    // 加载数据直到指定页
    async loadMoreDataUntilPage(targetPage) {
        this.loading = true;
        try {
            // 计算目标页需要的文件数量（不包含文件夹）
            // 目标页最后一个项目的索引 = targetPage * pageSize
            // 需要的文件数 = 目标索引 - 已有文件夹数量
            const targetIndex = targetPage * this.pageSize;
            const currentFolderCount = this.filteredTableData.filter(item => item.isFolder).length;
            const currentFileCount = this.filteredTableData.filter(item => !item.isFolder).length;
            
            // 需要加载的文件数量 = 目标位置需要的文件数 - 当前已加载的文件数
            const neededFileCount = Math.max(0, targetIndex - currentFolderCount - currentFileCount);
            
            if (neededFileCount > 0) {
                await fileManager.loadMoreFiles(
                    this.currentPath,
                    this.searchKeywords,
                    this.searchIncludeTags,
                    this.searchExcludeTags,
                    neededFileCount,
                    this.filters,
                    this.recursiveSearchResults
                );
                await this.fetchFileList({ preserveSelection: true });
            }

            this.currentPage = Math.min(targetPage, this.totalPages);
        } catch (error) {
            showRequestError(this.$message, error, this.$t('dashboard.loadDataFailed'));
        } finally {
            this.loading = false;
        }
    },
    // 判断是否为文件夹
    isFolder(item) {
        // 尊重文件列表的类型，避免把递归结果中的文件误判为文件夹。
        if (typeof item.isFolder === 'boolean') {
            return item.isFolder;
        }
        
        // 获取真实的文件路径（去除URL前缀）
        let path = item.name;
        if (path.startsWith('http')) {
            path = path.split('/file/')[1];
        }
        
        // 如果文件名包含'/'，需要判断是否是当前路径下的文件
        if (path && path.includes('/')) {
            // 获取相对于当前路径的部分
            const relativePath = this.currentPath ? 
                path.substring(this.currentPath.length) : 
                path;
            
            // 如果在根目录，第一个斜杠前的部分就是文件夹
            if (this.currentPath === '') {
                return !path.split('/')[0].includes('.');
            }
            
            // 如果在子文件夹中，检查相对路径是否还包含其他文件夹
            return relativePath.includes('/');
        }
        
        return false;
    },
    
    // 获取文件夹名称
    getFolderName(path) {
        let folderName = '';
        // 如果是文件夹路径，只返回最后一级文件夹名
        if (path && path.includes('/')) {
            const parts = path.split('/');
            // 如果是根目录下的文件夹
            if (this.currentPath === '') {
                folderName = parts[0];
            } else {
                // 如果是子文件夹
                const relativePath = path.substring(this.currentPath.length);
                folderName = relativePath.split('/')[0];
            }
        } else {
            folderName = path;
        }

        const maxLength = 20; // Adjust max length as needed
        if (folderName.length > maxLength) {
            const startLength = Math.floor((maxLength - 3) / 2);
            const endLength = Math.ceil((maxLength - 3) / 2);
            return `${folderName.substring(0, startLength)}...${folderName.substring(folderName.length - endLength)}`;
        }
        return folderName;
    },
    
    // 获取文件名称（去除路径和URL前缀）
    getFileName(path) {
        let fileName = path.split('/').pop();
        const maxLength = 20; // Adjust max length as needed, ensure it fits in one line
        if (fileName.length > maxLength) {
            const startLength = Math.floor((maxLength - 3) / 2);
            const endLength = Math.ceil((maxLength - 3) / 2);
            return `${fileName.substring(0, startLength)}...${fileName.substring(fileName.length - endLength)}`;
        }
        return fileName;
    },
    
    // 获取文件名前半部分（用于中间省略效果）
    getFileNameStart(name) {
        if (!name) return '';
        // 如果文件名较短，返回全部
        if (name.length <= 30) return name;
        // 保留开头部分（约60%的长度用于显示前半部分）
        const dotIndex = name.lastIndexOf('.');
        if (dotIndex > 0) {
            // 有扩展名的情况：返回文件名主体部分
            const baseName = name.substring(0, dotIndex);
            const keepLength = Math.min(baseName.length, Math.floor(name.length * 0.6));
            return baseName.substring(0, keepLength);
        }
        // 无扩展名的情况
        return name.substring(0, Math.floor(name.length * 0.6));
    },
    
    // 获取文件名后半部分（用于中间省略效果）
    getFileNameEnd(name) {
        if (!name) return '';
        // 如果文件名较短，返回空
        if (name.length <= 30) return '';
        // 保留末尾部分（包含扩展名）
        const dotIndex = name.lastIndexOf('.');
        if (dotIndex > 0) {
            // 有扩展名的情况：返回最后几个字符 + 扩展名
            const ext = name.substring(dotIndex);
            const baseName = name.substring(0, dotIndex);
            const keepLength = Math.min(8, Math.floor(baseName.length * 0.2));
            return '…' + baseName.substring(baseName.length - keepLength) + ext;
        }
        // 无扩展名的情况
        const keepLength = Math.min(10, Math.floor(name.length * 0.3));
        return '…' + name.substring(name.length - keepLength);
    },
    
    // 进入文件夹
    enterFolder(folderPath) {
        this.currentPage = 1;
        // 确保路径末尾有 '/'
        this.currentPath = folderPath + (folderPath.endsWith('/') ? '' : '/');
        // 刷新文件列表，到指定currentPath下
        this.refreshFileList();
    },
    
    // 导航到指定文件夹
    navigateToFolder(path) {
        this.currentPage = 1;
        // 确保空路径时不添加 '/'
        this.currentPath = path ? (path + (path.endsWith('/') ? '' : '/')) : '';
        // 刷新文件列表，到指定currentPath下
        this.refreshFileList();
    },
    
    // 获取文件列表
    async fetchFileList({ preserveSelection = false } = {}) {
        this.loading = true;
        try {
            // 从本地存储获取数据
            const data = fileManager.getLocalFileList();

            // 追加分页数据时保留当前选择，用类型和路径区分文件与文件夹。
            const selectedKeys = new Set(preserveSelection
                ? this.tableData.filter(item => item.selected)
                    .map(item => `${item.isFolder ? 'folder' : 'file'}:${item.name}`)
                : []);
            
            // 解析返回的数据
            const folders = new Set(this.recursiveSearchResults ? [] : data.directories || []);
            const files = data.files || [];

            // 处理文件夹数据
            const folderItems = Array.from(folders).map(folder => ({
                name: folder,
                isFolder: true,
                selected: selectedKeys.has(`folder:${folder}`),
                metadata: { FileName: folder.split('/').pop() }
            }));

            // 处理文件数据
            const fileItems = files.map(file => ({
                name: file.name,
                isFolder: false,
                selected: selectedKeys.has(`file:${file.name}`),
                metadata: file.metadata
            }));

            // 更新表格数据
            this.tableData = [...folderItems, ...fileItems];

            // 更新统计信息
            this.updateStats(data.totalCount, true);
            
            // 更新直接文件和文件夹数量
            this.directFileCount = data.directFileCount || 0;
            this.directFolderCount = data.directFolderCount || 0;

        } catch (error) {
            console.error('Error fetching file list:', error);
            this.$message.error(this.$t('dashboard.fetchFileListFailed'));
        } finally {
            this.loading = false;
        }
    },
    // 刷新文件列表
    async refreshFileList({ preserveSelection = false } = {}) {
        this.refreshController?.abort();
        const controller = new AbortController();
        this.refreshController = controller;
        const timer = setTimeout(() => controller.abort(), 60_000);
        this.refreshLoading = true;
        this.loading = true;
        try {
            // 传递标签参数和筛选参数到后端
            const success = await fileManager.refreshFileList(
                this.currentPath, 
                this.searchKeywords,
                this.searchIncludeTags,
                this.searchExcludeTags,
                this.filters,
                this.recursiveSearchResults,
                controller.signal
            );
            if (this.refreshController !== controller) return false;
            if (!success) {
                this.$message.error(this.$t('dashboard.refreshFailed'));
                return false;
            }
            await this.fetchFileList({ preserveSelection });
            return true;
        } catch (error) {
            showRequestError(this.$message, error, this.$t('dashboard.refreshFailed'));
            return false;
        } finally {
            clearTimeout(timer);
            if (this.refreshController === controller) {
                this.refreshController = null;
                this.refreshLoading = false;
                this.loading = false;
            }
        }
    },
    // 刷新本地文件列表
    async refreshLocalFileList() {
        this.refreshLoading = true;
        this.loading = true;
        try {
            await this.fetchFileList();
        } catch (error) {
            console.error('Error refreshing local file list:', error);
            this.$message.error(this.$t('dashboard.refreshFailed'));
        } finally {
            this.refreshLoading = false;
            this.loading = false;
        }
    },
    // Tag management methods
    handleTagManagement(fileId) {
        this.currentTagFile = fileId;
        this.showTagDialog = true;
    },
    handleBatchTagManagement() {
        if (this.selectedFiles.length === 0) {
            this.$message.warning(this.$t('dashboard.selectFilesFirst'));
            return;
        }
        this.showBatchTagDialog = true;
    },
    handleTagsUpdated(tags) {
        this.handleBatchTagsUpdated([{ fileId: this.currentTagFile, tags, saved: true }]);
    },
    handleBatchTagsUpdated(results) {
        const updates = new Map(results.filter(result => result.saved).map(result => [result.fileId, result.tags]));
        for (const file of this.tableData) {
            if (updates.has(file.name)) file.metadata = { ...file.metadata, Tags: updates.get(file.name) };
        }
        if (this.detailFile && updates.has(this.detailFile.name)) {
            this.detailFile.metadata = { ...this.detailFile.metadata, Tags: updates.get(this.detailFile.name) };
        }
        const cached = fileManager.getLocalFileList();
        for (const file of cached.files || []) {
            if (updates.has(file.name)) file.metadata = { ...file.metadata, Tags: updates.get(file.name) };
        }
        fileManager.updateFileListCache(cached);
    },
    handleMetadataUpdated(fileId, updatedMetadata) {
        // 合并更新后的 metadata；有效期改为永久时服务端不再返回 ExpiresAt，需要同步移除
        const merge = (metadata) => {
            const merged = { ...metadata, ...updatedMetadata };
            if (!('ExpiresAt' in updatedMetadata)) delete merged.ExpiresAt;
            return merged;
        };
        // 更新 tableData 中对应文件的 metadata
        const fileIndex = this.tableData.findIndex(f => f.name === fileId);
        if (fileIndex !== -1) {
            this.tableData[fileIndex].metadata = merge(this.tableData[fileIndex].metadata);
        }
        // 如果 detailFile 正在显示该文件，同步更新 detailFile
        if (this.detailFile && this.detailFile.name === fileId) {
            this.detailFile.metadata = merge(this.detailFile.metadata);
        }
    },
    handleFileRenamed(oldFileId, newFileId, updatedMetadata) {
        // 更新 tableData 中对应文件的 name（File_ID）和 metadata
        const fileIndex = this.tableData.findIndex(f => f.name === oldFileId);
        if (fileIndex !== -1) {
            this.tableData[fileIndex].name = newFileId;
            this.tableData[fileIndex].metadata = { ...this.tableData[fileIndex].metadata, ...updatedMetadata };
        }
        // 更新 detailFile 引用并关闭/重新打开详情弹窗以刷新链接
        if (this.detailFile && this.detailFile.name === oldFileId) {
            this.detailFile.name = newFileId;
            this.detailFile.metadata = { ...this.detailFile.metadata, ...updatedMetadata };
            // 关闭详情弹窗，然后在下一个 tick 重新打开以刷新所有链接
            this.showdetailDialog = false;
            this.$nextTick(() => {
                this.showdetailDialog = true;
            });
        }
    },
    // 生成单个文件链接
    generateFileLink(key, metadata) {
        return getManagementCopyLink({ name: key, metadata }, this.rootUrl, this.defaultUrlFormat, this.defaultUrlContents);
    },
    // 复制文件夹中所有文件的链接
    async handleFolderCopy(folderName) {
        // 显示加载状态
        const loading = this.$loading({
            lock: true,
            text: this.$t('dashboard.fetchingFileList')
        });
        
        try {
            // 调用 list API 递归获取文件夹内所有文件
            const response = await fetchWithAuth(
                `/api/manage/list?dir=${encodeURIComponent(folderName)}&recursive=true&count=-1`,
                { method: 'GET' }
            );
            
            const data = await requireOk(response).json();
            loading.close();
            
            if (!data.files || data.files.length === 0) {
                this.$message.warning(this.$t('dashboard.folderEmptyNoLinks'));
                return;
            }
            
            // 根据当前链接格式生成所有文件链接
            const links = data.files.map(file => {
                return this.generateFileLink(file.name, file.metadata);
            }).filter(link => link);
            
            if (links.length === 0) {
                this.$message.warning(this.$t('dashboard.noLinksAvailable'));
                return;
            }
            
            // 复制到剪贴板
            const text = links.join('\n');
            if (navigator.clipboard) {
                await navigator.clipboard.writeText(text);
                this.$message.success(this.$t('dashboard.copiedFileLinks', { count: links.length }));
            } else {
                this.copyToClipboardFallback(text);
                this.$message.success(this.$t('dashboard.copiedFileLinks', { count: links.length }));
            }
        } catch (error) {
            loading.close();
            console.error('Copy folder links failed:', error);
            showRequestError(this.$message, error, this.$t('dashboard.copyFolderLinksFailed'));
        }
    },
},
mounted() {
    // 初始化背景图
    this.initializeBackground('adminBkImg', '.container', false, true);
    this.updateResponsivePageSize();
    window.addEventListener('resize', this.updateResponsivePageSize);

    this.loading = true;
    // 路由守卫已通过 /api/auth/sessionCheck 验证认证状态
    this.showLogoutButton = this.$store.state.adminLoggedIn;
    // 首次加载时刷新文件列表
    this.refreshFileList().then(success => {
        if (success) this.extractChannelNames();
    });

    // 读取自定义链接设置项
    this.customUrlPrefix = this.adminUrlSettings.customUrlPrefix;
    this.useCustomUrl = this.adminUrlSettings.useCustomUrl;

    // 恢复视图模式偏好
    const savedViewMode = localStorage.getItem('viewMode');
    if (savedViewMode === 'card' || savedViewMode === 'list') {
        this.viewMode = savedViewMode;
    }
},
beforeUnmount() {
    this.refreshController?.abort();
    this.refreshController = null;
    if (this.operationController) {
        this.operationController.abort();
        this.$message.warning(this.$t('dashboard.operationInterrupted'));
    }
    this.cancelSearchIconPress();
    window.removeEventListener('resize', this.updateResponsivePageSize);
}

};
</script>

<style src="@/styles/settings-dialog.css"></style>
<style scoped>
.operation-report {
    display: flex;
    flex-direction: column;
    gap: 12px;
}
.operation-counts {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 4px 20px;
    font-weight: 500;
}
.operation-failure {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 4px 12px;
    padding: 10px 0;
    overflow-wrap: anywhere;
    border-bottom: 1px solid var(--el-border-color-lighter);
}
.operation-failure small {
    color: var(--el-color-danger);
}
</style>
<style scoped src="@/styles/admin-common.css"></style>

<style scoped>
.link-content-setting {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding-bottom: 16px;
    border-bottom: 1px solid var(--el-border-color-lighter);
}
.link-content-setting > .setting-label {
    align-self: flex-start;
    text-align: left;
}
.link-custom-setting {
    display: flex;
    flex-direction: column;
    gap: 12px;
}
.link-setting-header {
    display: flex;
    align-items: center;
    gap: 2px;
}
.link-preference-tooltip {
    --link-example-prefix: #b45309;
    --link-example-file-id: #15803d;
    max-width: min(320px, calc(100vw - 48px));
    line-height: 1.6;
    overflow-wrap: anywhere;
}
:global(html.dark .link-preference-tooltip) {
    --link-example-prefix: #ffb74d;
    --link-example-file-id: #81c784;
}
.link-preference-tooltip :deep(.custom-prefix-example) {
    color: var(--link-example-prefix);
    font-weight: 600;
}
.link-preference-tooltip :deep(.file-id-example) {
    color: var(--link-example-file-id);
    font-weight: 600;
}
.link-content-options {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 16px;
}
.link-content-options :deep(.el-radio) {
    margin-right: 0;
    white-space: normal;
    height: auto;
    min-height: 32px;
}
.container {
    background: var(--admin-container-bg-color);
    min-height: 100vh;
    font-family: 'Arial', sans-serif;
    color: var(--admin-container-color);
    margin: 0;
    padding: 0;
}

/* 确保el-container和el-main不裁剪内容 */
:deep(.el-container) {
    overflow: visible;
}

:deep(.el-main) {
    overflow: visible;
}

:deep(.el-dialog) {
    border-radius: 12px;
    background-color: var(--dialog-bg-color);
    box-shadow: var(--dialog-box-shadow);
}

@media (max-width: 768px) {
    .pagination-container :deep(.btn-prev),
    .pagination-container :deep(.btn-next) {
        display: none !important;
    }
}


/* 面包屑容器，包含路径和文件数量 */
.breadcrumb-container {
    display: flex;
    align-items: center;
    justify-content: flex-start;
    gap: 12px;
    padding: 0 10px; /* 与 .content 的 padding 对齐 */
    margin-top: 12px;
    margin-bottom: 4px; /* 与下方内容的间距 */
}

.breadcrumb-view-toggle {
    position: relative;
    height: 32px;
    box-sizing: border-box;
    flex: 0 0 auto;
    display: inline-flex;
    align-items: center;
    gap: 2px;
    padding: 2px;
    border: 1px solid var(--glass-border);
    border-radius: 10px;
    background: var(--glass-bg);
    box-shadow: none;
    overflow: hidden;
    transition: background-color 0.2s ease, border-color 0.2s ease;
}

.breadcrumb-view-toggle:hover {
    border-color: var(--glass-border-hover);
}

.breadcrumb-view-toggle::before {
    content: "";
    position: absolute;
    top: 2px;
    left: 2px;
    width: 28px;
    height: 26px;
    border-radius: 5px;
    background: color-mix(in srgb, var(--primary-color) 12%, transparent);
    transform: translateX(0);
    transition: transform var(--highlight-transition);
    pointer-events: none;
}

.breadcrumb-view-toggle.is-list::before {
    transform: translateX(30px);
}

.breadcrumb-view-button {
    position: relative;
    z-index: 1;
    width: 28px;
    height: 26px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 0;
    border: none;
    border-radius: 5px;
    color: var(--el-text-color-secondary);
    background: transparent;
    cursor: pointer;
    transition: color var(--highlight-transition);
}

.breadcrumb-view-button:hover {
    color: var(--primary-color-accent);
}

.breadcrumb-view-button.is-active {
    color: var(--primary-color-accent);
    background: transparent;
    box-shadow: none;
}

.breadcrumb-view-icon {
    width: 14px;
    height: 14px;
}

.breadcrumb-sort-dropdown {
    flex: 0 0 auto;
}

.breadcrumb-sort-button {
    width: 44px;
    height: 32px;
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 0;
    border: 1px solid var(--glass-border);
    border-radius: 10px;
    color: var(--el-text-color-secondary);
    background: var(--glass-bg);
    box-shadow: none;
    cursor: pointer;
    transition: color 0.16s ease, background-color 0.2s ease, border-color 0.2s ease;
}

.breadcrumb-sort-button:hover,
.breadcrumb-sort-button:focus-visible {
    border-color: var(--glass-border-hover);
    color: var(--primary-color-accent);
}

.breadcrumb-sort-button:focus-visible {
    outline: none;
}

.breadcrumb-sort-icon {
    width: 30px;
    height: 18px;
    overflow: visible;
}

.sort-field-glyph,
.sort-order-glyph {
    fill: none;
    stroke: currentColor;
    stroke-width: 1.6;
    stroke-linecap: round;
    stroke-linejoin: round;
}

.sort-order-glyph {
    stroke-width: 1.9;
}

@media (max-width: 768px) {
    .breadcrumb-container {
        flex-direction: row;
        align-items: center;
        gap: 8px;
        padding: 0 5px;
        margin-top: 8px;
        margin-bottom: 2px;
    }
    .breadcrumb-view-toggle {
        height: 28px;
        padding: 2px;
        border-radius: 8px;
    }
    .breadcrumb-view-toggle::before {
        width: 24px;
        height: 22px;
        border-radius: 6px;
    }
    .breadcrumb-view-toggle.is-list::before {
        transform: translateX(26px);
    }
    .breadcrumb-view-button {
        width: 24px;
        height: 22px;
        border-radius: 6px;
    }
    .breadcrumb-view-icon {
        width: 12px;
        height: 12px;
    }
    .breadcrumb-sort-button {
        width: 40px;
        height: 28px;
        border-radius: 8px;
    }
    .breadcrumb-sort-icon {
        width: 27px;
        height: 16px;
    }
}

/* 文件数量小徽章 */
.stats-badge {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-size: 12px;
    font-weight: 500;
    color: var(--el-text-color-secondary);
    background: var(--glass-bg);
    padding: 4px 12px;
    border-radius: 12px;
    border: 1px solid var(--glass-border);
    box-shadow: none;
    transition: background-color 0.2s ease, border-color 0.2s ease;
    white-space: nowrap;
    flex-shrink: 0;
    margin-left: auto;
}
.stats-badge:hover {
    border-color: var(--glass-border-hover);
}

.stats-badge-icon {
    font-size: 11px;
    opacity: 0.8;
}

@media (max-width: 768px) {
    .stats-badge {
        font-size: 10px;
        padding: 2px 6px;
        border-radius: 8px;
    }
    
    .stats-badge-icon {
        font-size: 9px;
    }
}


/* 搜索区域样式（包含搜索框和筛选按钮） */
.search-area {
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 8px;
}
@media (max-width: 768px) {
    .search-area {
        width: 100%;
        gap: 6px;
    }
}

/* 搜索卡片样式 */
.search-icon-trigger {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 0;
    border: none;
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: pointer;
    touch-action: manipulation;
    user-select: none;
    -webkit-touch-callout: none;
    outline: none;
    visibility: hidden;
    pointer-events: none;
}

.search-icon-trigger:focus-visible {
    outline: 2px solid var(--primary-color-accent);
    outline-offset: 3px;
    border-radius: 3px;
}

.search-card:focus-within .search-icon-trigger,
.search-card.is-settings-open .search-icon-trigger {
    visibility: visible;
    pointer-events: auto;
}

.search-result-menu {
    min-width: 200px;
}

.search-result-option {
    width: 100%;
    font-family: inherit;
    text-align: left;
}

.search-result-settings-title {
    padding: 6px 12px;
    margin-bottom: 4px;
    font-size: 12px;
    font-weight: 600;
    color: var(--el-text-color-secondary);
}

.search-result-option-icon {
    width: 16px;
    margin-right: 8px;
    flex-shrink: 0;
}

.search-result-option-check {
    margin-left: auto;
    padding-left: 12px;
    color: var(--primary-color-accent);
}

.search-card {
    display: flex;
    align-items: center;
    min-width: 0;
}
.search-card :deep(.el-input) {
    background: transparent !important;
    border: none !important;
    box-shadow: none !important;
}
.search-card :deep(.el-input__wrapper) {
    min-width: 0;
    padding: 0 14px;
    border-radius: 20px;
    background: var(--glass-bg);
    backdrop-filter: blur(20px) saturate(1.4);
    -webkit-backdrop-filter: blur(20px) saturate(1.4);
    border: 1px solid var(--glass-border);
    box-shadow: var(--glass-shadow);
}

.search-card :deep(.el-input__inner) {
    width: 280px;
    height: 40px;
    font-size: 1.2em;
    min-width: 0;
    border: none;
    transition: width 0.25s ease;
    background: none;
}

.search-card :deep(.el-input__inner::placeholder) {
    color: var(--el-text-color-placeholder);
    font-style: italic;
    font-weight: 400;
    font-size: 14px;
    opacity: 0.6;
    letter-spacing: 0.5px;
    transition: all 0.3s ease;
}

.search-card :deep(.el-input__inner:focus::placeholder) {
    opacity: 0.4;
    transform: translateX(5px);
}
@media (max-width: 768px) {
    .search-card :deep(.el-input__wrapper) {
        padding: 0 12px;
    }

    .search-card {
        flex: 1;
    }

    .search-card :deep(.el-input__inner) {
        width: 100%;
        height: 32px;
        font-size: 1em;
    }
}
.search-card:focus-within :deep(.el-input__inner),
.search-card.is-settings-open :deep(.el-input__inner) {
    width: 350px;
}
@media (max-width: 768px) {
    .search-card:focus-within :deep(.el-input__inner),
    .search-card.is-settings-open :deep(.el-input__inner) {
        width: 100%;
    }
}
@media (prefers-reduced-motion: reduce) {
    .search-card :deep(.el-input__inner),
    .search-card :deep(.el-input__inner::placeholder) {
        transition: none;
    }
}
.search-icon {
    cursor: pointer;
    color: var(--admin-container-color);
    transition: all 0.3s ease;
    font-size: 1.3em;
    opacity: 0;
    transform: scale(0.8);
    pointer-events: none;
}
.search-card:focus-within .search-icon,
.search-card.is-settings-open .search-icon {
    opacity: 1;
    transform: scale(1);
    pointer-events: auto;
}
.search-icon-trigger:hover .search-icon {
    color: var(--primary-color-accent);
    transform: scale(1.2);
}
.search-card :deep(.el-input__suffix) {
    display: flex;
    align-items: center;
    right: 10px;
}

/* 主容器样式 */
.main-container {
    display: flex;
    flex-direction: column;
    padding: 20px 60px;
    min-height: calc(100vh - 80px);
}

.main-container.has-batch-toolbar {
    padding-bottom: 72px;
}

@media (max-width: 768px) {
    .main-container {
        margin-top: 0;
        padding: 8px 10px 16px;
    }
    .main-container.has-batch-toolbar {
        padding-bottom: 86px;
    }
}

.content {
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    grid-template-rows: repeat(3, 1fr);
    gap: 20px;
    padding: 10px;
    padding-bottom: 0px;
    flex-grow: 1;
    min-height: 80vh;
}

.content.is-drag-selecting,
.list-view.is-drag-selecting {
    cursor: crosshair;
}

/* 框选期间由容器接收指针，经过文件时不会触发悬停按钮或视频预览。 */
.content.is-drag-selecting :deep(.img-card),
.list-view.is-drag-selecting :deep(.list-item) {
    pointer-events: none;
}

@media (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) {
    .content :deep(.img-card) {
        transition: border-color 0.2s ease;
    }
}

@media (hover: hover) and (pointer: fine) {
    .content :deep(.img-card:hover) {
        border-color: var(--glass-border-hover);
    }
}

.content :deep(.img-card .el-checkbox),
.list-view :deep(.list-col-checkbox .el-checkbox) {
    --el-checkbox-input-width: 16px;
    --el-checkbox-input-height: 16px;
}

.content :deep(.img-card .el-checkbox) {
    position: absolute;
    top: 0;
    right: 0;
    z-index: 10;
    width: 36px;
    height: 36px;
    margin: 0;
    justify-content: center;
}

@media (max-width: 768px) {
    .content :deep(.img-card .el-checkbox),
    .list-view :deep(.list-col-checkbox .el-checkbox) {
        --el-checkbox-input-width: 14px;
        --el-checkbox-input-height: 14px;
    }

    .content :deep(.img-card .el-checkbox) {
        width: 32px;
        height: 32px;
    }
}

.content :deep(.el-checkbox__inner),
.list-view :deep(.el-checkbox__inner) {
    transition: background-color var(--highlight-transition), border-color var(--highlight-transition);
}

.content :deep(.el-checkbox__inner::after),
.list-view :deep(.el-checkbox__inner::after) {
    transition: transform var(--highlight-transition);
}

/* 空状态样式 */
.empty-state {
    grid-column: 1 / -1;
    grid-row: 1 / -1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 60px 20px;
    color: var(--admin-container-color);
    opacity: 0.6;
}

.empty-icon {
    font-size: 64px;
    margin-bottom: 20px;
    color: var(--admin-container-color);
    opacity: 0.3;
}

.empty-text {
    font-size: 18px;
    font-weight: 500;
    margin: 0 0 8px 0;
}

.empty-hint {
    font-size: 14px;
    margin: 0;
    opacity: 0.7;
}

.list-empty {
    padding: 80px 20px;
}

/* 移动端卡片视图 */
@media (max-width: 768px) {
    .content {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        grid-template-rows: none;
        gap: 8px;
        margin-top: 15px;
        padding: 0;
        flex-grow: 0;
        min-height: auto;
        align-content: start;
        align-items: start;
    }
}

/* 列表视图样式 - 仅保留容器和表头 */
.list-view {
    display: flex;
    flex-direction: column;
    gap: 0;
    background: var(--admin-dashboard-imgcard-bg-color);
    border: 1px solid var(--glass-border);
    border-radius: 12px;
    overflow-x: auto;
    overflow-y: visible;
    box-shadow: var(--admin-dashboard-imgcard-shadow);
    margin-top: 15px;
}

.list-header {
    display: grid;
    grid-template-columns: 50px 60px minmax(180px, 1fr) 130px 100px 110px 130px 80px 100px 120px;
    padding: 12px 20px;
    background: var(--admin-dashboard-stats-bg);
    font-weight: 600;
    font-size: 13px;
    color: var(--el-text-color-secondary);
    border-bottom: 1px solid var(--el-border-color-lighter);
    min-width: fit-content;
}

.list-col {
    display: flex;
    align-items: center;
}

.list-col-checkbox {
    justify-content: center;
    min-width: 40px;
}

/* 移动端列表视图 */
@media (max-width: 768px) {
    .list-header {
        display: none;
    }
}

.question-icon {
    margin: 0 3px;
}

.breadcrumb {
    height: 32px;
    box-sizing: border-box;
    display: flex;
    align-items: center;
    padding: 0 12px;
    background-color: var(--glass-bg);
    border: 1px solid var(--glass-border);
    border-radius: 10px;
    font-size: 0.95em;
    box-shadow: none;
    cursor: pointer;
    transition: background-color 0.2s ease, border-color 0.2s ease;
}
.breadcrumb:hover {
    border-color: var(--glass-border-hover);
}

.breadcrumb-home-icon {
    font-size: 14px;
    color: var(--el-text-color-secondary);
    cursor: pointer;
    transition: color 0.2s ease;
}

.breadcrumb-home-icon:hover {
    color: var(--primary-color-accent);
}

:deep(.el-breadcrumb__item) {
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    height: 100%;
    line-height: 32px;
}
:deep(.el-breadcrumb),
:deep(.el-breadcrumb__inner),
:deep(.el-breadcrumb__separator) {
    display: inline-flex;
    align-items: center;
    height: 100%;
    line-height: 32px;
}
:deep(.el-breadcrumb__inner) {
    cursor: pointer;
}
:deep(.el-breadcrumb__inner:hover) {
    color: var(--primary-color-accent);
}

/* 移动端目录触发按钮 */
.mobile-directory-trigger {
    display: none;
    align-items: center;
    flex: 1 1 auto;
    min-width: 0;
    height: 28px;
    box-sizing: border-box;
    gap: 6px;
    padding: 0 10px;
    background: var(--glass-bg);
    border-radius: 8px;
    border: 1px solid var(--glass-border);
    cursor: pointer;
    transition: background-color 0.2s ease, border-color 0.2s ease;
}
.mobile-directory-trigger:active {
    border-color: var(--glass-border-hover);
}

.breadcrumb-view-toggle,
.breadcrumb,
.stats-badge,
.refresh-btn,
.mobile-directory-trigger {
    backdrop-filter: blur(20px) saturate(1.4);
    -webkit-backdrop-filter: blur(20px) saturate(1.4);
}

.mobile-directory-icon {
    flex: 0 0 auto;
    font-size: 12px;
    color: var(--primary-color-accent);
}

.mobile-directory-path {
    display: block;
    flex: 1 1 auto;
    min-width: 0;
    font-size: 12px;
    font-weight: 500;
    line-height: 1;
    color: var(--el-text-color-primary);
    max-width: none;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.mobile-directory-arrow {
    flex: 0 0 auto;
    font-size: 8px;
    color: var(--el-text-color-secondary);
}

/* 桌面端显示面包屑，隐藏移动端触发器 */
.desktop-only {
    display: block;
}

@media (max-width: 768px) {
    .mobile-directory-trigger {
        display: flex;
    }
    
    .desktop-only {
        display: none !important;
    }
    
    .breadcrumb-container {
        padding: 0;
        margin-left: 0;
        width: 100%;
        box-sizing: border-box;
    }
}

.sort-dropdown-menu {
    min-width: 205px;
}

.sort-order-wrapper {
    padding: 0 12px;
    text-align: center;
}

.sort-divider {
    margin: 8px 0 !important;
}

.sort-dropdown-menu :deep(.el-dropdown-menu__item) {
    justify-content: space-between;
}

.sort-dropdown-menu :deep(.el-dropdown-menu__item.is-selected) {
    color: var(--primary-color-accent);
}

.sort-field-check {
    width: 12px;
    margin-left: 16px;
}

</style>
