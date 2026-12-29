<template>
    <div class="container">
        <AdminHeader active-tab="customerConfig" />
        <div class="main-container" data-entry="up">
            <el-table :data="paginatedData" :default-sort="{ prop: 'count', order: 'descending' }" row-key="ip" class="main-table" table-layout="fixed" v-loading="loading" @expand-change="handleExpandChange">
                <el-table-column type="expand" width="48">
                    <template v-slot="props">
                        <div style="margin: 8px;">
                            <h3 style="text-align: center;">{{ $t('customerConfig.uploadFileList') }}</h3>
                            <el-table
                                :key="props.row.fileOrder"
                                :data="props.row.files?.data"
                                :default-sort="{ prop: 'metadata.TimeStamp', order: props.row.fileOrder }"
                                :max-height="400"
                                v-loading="!!props.row.fileRequest"
                                @sort-change="loadFiles(props.row, 1, $event.order)"
                            >
                                <el-table-column prop="metadata.FileName" :label="$t('customerConfig.fileNameCol')"></el-table-column>
                                <el-table-column :label="$t('customerConfig.filePreview')">
                                    <template v-slot="{ row }">
                                        <el-image v-if="isImageFile(row)" :src="'/file/' + row.id + '?from=admin'" fit="cover" lazy style="width: 100px; height: 100px;"></el-image>
                                        <video v-else-if="isVideoFile(row)" :src="'/file/' + row.id + '?from=admin'" controls preload="none" style="width: 100px; height: 100px;"></video>
                                        <div v-else style="width: 100px; height: 100px; display: flex; justify-content: center; align-items: center;">
                                            <font-awesome-icon icon="file" style="font-size: 2em;"></font-awesome-icon>
                                        </div>
                                    </template>
                                </el-table-column>
                                <el-table-column
                                    :label="$t('customerConfig.uploadTimeCol')"
                                    prop="metadata.TimeStamp"
                                    sortable="custom"
                                    :sort-orders="['descending', 'ascending']">
                                    <template v-slot="{ row }">
                                        {{ formatTimeStamp(row.metadata.TimeStamp) }}
                                    </template>
                                </el-table-column>
                            </el-table>
                            <div v-if="props.row.files && props.row.count > filePageSize" class="pagination-container">
                                <el-pagination
                                    background
                                    layout="prev, pager, next"
                                    :total="props.row.count"
                                    :current-page="props.row.files.page"
                                    :page-size="filePageSize"
                                    :pager-count="pagerCount"
                                    :disabled="!!props.row.fileRequest"
                                    @current-change="loadFiles(props.row, $event)"
                                />
                            </div>
                        </div>
                    </template>
                </el-table-column>
                <el-table-column prop="ip" :label="$t('customerConfig.ipAddress')" min-width="180"></el-table-column>
                <el-table-column prop="address" :label="$t('customerConfig.address')" min-width="220"></el-table-column>
                <el-table-column prop="count" :label="$t('customerConfig.uploadCount')" sortable min-width="110"></el-table-column>
                <el-table-column :label="$t('customerConfig.allowUpload')" :fixed="allowUploadColumnFixed" :width="allowUploadColumnWidth" align="center">
                    <template v-slot="{ row }">
                        <el-switch
                            class="allow-upload-switch"
                            :model-value="row.enable"
                            :loading="row.saving"
                            :active-text="$t('customerConfig.allow')"
                            :inactive-text="$t('customerConfig.deny')"
                            @change="handleSwitchEnable(row, $event)"
                        >
                        </el-switch>
                    </template>
                </el-table-column>
            </el-table>

            <!-- 分页组件 -->
            <div class="pagination-container">
                <div class="pagination-center">
                    <el-pagination
                        background
                        layout="prev, pager, next"
                        :total="dealedData.length"
                        :current-page="currentPage"
                        :page-size="pageSize"
                        :pager-count="pagerCount"
                        @current-change="handlePageChange"
                    ></el-pagination>
                    <el-button v-if="hasMore && currentPage === Math.ceil(dealedData.length / pageSize)" type="primary" @click="loadMoreData" :loading="loading" class="load-more">{{ $t('customerConfig.loadMore') }}</el-button>
                </div>
            </div>
        </div>
    </div>
</template>

<script>
import { markRaw } from 'vue';
import { requireOk, showRequestError } from '@/utils/requestError';
import fetchWithAuth from '@/utils/fetchWithAuth';
import AdminHeader from '@/components/dashboard/AdminHeader.vue';
import backgroundManager from '@/mixins/backgroundManager';
import { isImageFile, isVideoFile } from '@/utils/mimeTypes';

export default {
    name: 'CustomerConfig',
    mixins: [backgroundManager],
    data() {
        return {
            dealedData: [],
            hasMore: true,
            blockipList: [], // 禁止上传的IP列表

            loading: false,
            viewportWidth: window.innerWidth,

            // 分页数据
            currentPage: 1,
            pageSize: 10, // 默认每页10条
            filePageSize: 20,
        }
    },
    components: {
        AdminHeader
    },
    computed: {
        isMobile() {
            return this.viewportWidth < 768;
        },
        pagerCount() {
            return this.isMobile ? 5 : 7;
        },
        allowUploadColumnFixed() {
            return this.isMobile ? 'right' : false;
        },
        allowUploadColumnWidth() {
            return this.isMobile ? 96 : 170;
        },
        paginatedData() {
            // 计算分页数据
            const start = (this.currentPage - 1) * this.pageSize;
            const end = start + this.pageSize;
            return this.dealedData.slice(start, end);
        }
    },
    methods: {
        isImageFile,
        isVideoFile,
        formatTimeStamp(timeStamp) {
            return new Date(timeStamp).toLocaleString();
        },
        async handleSwitchEnable(row, enabled) {
            row.saving = true;
            try {
                const action = enabled ? 'whiteip' : 'blockip';
                const response = await fetchWithAuth('/api/manage/cusConfig/' + action, {
                    method: 'POST',
                    body: row.ip
                });
                requireOk(response);
                row.enable = enabled;
                if (enabled) this.blockipList = this.blockipList.filter(ip => ip !== row.ip);
                else this.blockipList.push(row.ip);
            } catch (error) {
                showRequestError(this.$message, error, this.$t('customerConfig.updateFailed'));
            } finally {
                row.saving = false;
            }
        },
        handlePageChange(page) {
            this.currentPage = page;
            // 到最后一页时，加载更多数据
            if (page === Math.ceil(this.dealedData.length / this.pageSize)) {
                this.loadMoreData();
            }
        },
        handleExpandChange(row, expandedRows) {
            if (row.files || row.fileRequest || !expandedRows.some(item => item.ip === row.ip)) return;
            return this.loadFiles(row, 1);
        },
        async loadFiles(row, page, order = row.fileOrder) {
            row.fileRequest?.abort();
            const request = markRaw(new AbortController());
            row.fileRequest = request;
            row.fileOrder = order || 'descending';
            const params = new URLSearchParams({
                ip: row.ip,
                start: (page - 1) * this.filePageSize,
                count: this.filePageSize,
                order: row.fileOrder === 'ascending' ? 'asc' : 'desc',
            });
            try {
                const response = await fetchWithAuth('/api/manage/cusConfig/files?' + params, { signal: request.signal });
                const { data, total } = await requireOk(response).json();
                if (request.signal.aborted) return;
                // 翻页前若末页已被删除，回到仍有文件的最后一页。
                const lastPage = Math.max(1, Math.ceil(total / this.filePageSize));
                if (page > lastPage && total) return this.loadFiles(row, lastPage);
                row.files = { data, page: total ? page : 1, order: row.fileOrder };
                row.count = total;
            } catch (err) {
                if (request.signal.aborted) return;
                row.fileOrder = row.files?.order || 'descending';
                showRequestError(this.$message, err, this.$t('customerConfig.loadError'));
            } finally {
                if (row.fileRequest === request) row.fileRequest = null;
            }
        },
        async loadMoreData() {
            if (this.loading || !this.hasMore) return;
            this.loading = true;
            const start = this.dealedData.length;
            const count = this.pageSize * 2;
            try {
                const response = await fetchWithAuth(`/api/manage/cusConfig/list?start=${start}&count=${count}`);
                const result = await requireOk(response).json();
                if (start === 0) {
                    const blocked = await fetchWithAuth('/api/manage/cusConfig/blockipList');
                    this.blockipList = (await requireOk(blocked).text()).split(',');
                }
                this.hasMore = result.length === count;
                this.dealedData.push(...result.map(item => ({
                    ...item,
                    files: null,
                    fileOrder: 'descending',
                    fileRequest: null,
                    saving: false,
                    enable: !this.blockipList.includes(item.ip)
                })));
            } catch (error) {
                showRequestError(this.$message, error, this.$t('customerConfig.loadError'));
            } finally {
                this.loading = false;
            }
        },
        handleResize() {
            this.viewportWidth = window.innerWidth;
        }
    },
    mounted() {
        window.addEventListener('resize', this.handleResize);

        // 初始化背景图
        this.initializeBackground('adminBkImg', '.container', false, true);

        this.loadMoreData();
    },
    beforeUnmount() {
        window.removeEventListener('resize', this.handleResize);
        for (const row of this.dealedData) row.fileRequest?.abort();
    }
}
</script>

<style scoped src="@/styles/admin-common.css"></style>

<style scoped>
.main-table {
    width: 95%;
    max-width: 1400px;
    border-radius: 16px;
    box-shadow: var(--glass-shadow);
    min-height: 530px;
    overflow: hidden;
    border: 1px solid var(--glass-border);
    background: var(--glass-bg) !important;
    backdrop-filter: blur(20px) saturate(1.4);
    -webkit-backdrop-filter: blur(20px) saturate(1.4);
}

.main-table :deep(.el-table__inner-wrapper) {
    background: transparent !important;
}

.main-table :deep(.el-table__header-wrapper) {
    background: var(--glass-header-bg) !important;
}

.main-table :deep(.el-table__header th) {
    background: transparent !important;
}

.main-table :deep(.el-table__body-wrapper) {
    background: transparent !important;
}

.main-table :deep(.el-table__row) {
    background: transparent !important;
}

.main-table :deep(.el-table__row td) {
    background: transparent !important;
}

.main-table :deep(.el-table__row:hover td) {
    background: var(--glass-header-bg) !important;
}

.main-table :deep(.el-table__expanded-cell) {
    background: var(--glass-header-bg) !important;
}

.container {
    background: var(--admin-container-bg-color);
    min-height: var(--page-height);
    font-family: 'Arial', sans-serif;
    color: var(--admin-container-color);
    margin: 0;
    padding: 0;
}

.main-container {
    display: flex;
    flex-direction: column;
    align-items: center;
    margin-top: 32px;
}

@media (max-width: 768px) {
    .main-container {
        margin-top: 12px;
    }

    .allow-upload-switch :deep(.el-switch__label) {
        display: none;
    }

    .main-table :deep(.el-table-fixed-column--right),
    .main-table :deep(.el-table__fixed-right-patch) {
        background: var(--glass-bg) !important;
        backdrop-filter: blur(20px) saturate(1.4);
        -webkit-backdrop-filter: blur(20px) saturate(1.4);
    }

    .main-table :deep(.el-table__body-wrapper .el-table__row td.el-table-fixed-column--right) {
        background: var(--glass-bg) !important;
        backdrop-filter: blur(20px) saturate(1.4);
        -webkit-backdrop-filter: blur(20px) saturate(1.4);
    }

    .main-table :deep(.el-table__header-wrapper .el-table-fixed-column--right),
    .main-table :deep(.el-table__body-wrapper .el-table__row:hover .el-table-fixed-column--right) {
        background: var(--glass-header-bg) !important;
        backdrop-filter: blur(20px) saturate(1.4);
        -webkit-backdrop-filter: blur(20px) saturate(1.4);
    }
}

</style>
