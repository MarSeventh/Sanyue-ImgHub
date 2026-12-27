// 文件管理器工具类
import { requireOk } from '@/utils/requestError';
import fetchWithAuth from '@/utils/fetchWithAuth';
import { toast } from '@/utils/toast';
import i18n from '@/locales';

class FileManager {
    constructor() {
        this.FILE_LIST_PATH = 'data/fileList.json';
        this.fileListCache = null;
        this.storageWarningShown = false;
        this.recentDeletes = new Map();
    }

    // 从本地存储读取文件列表
    getLocalFileList() {
        const fileList = this.getMutableFileList();
        return {
            ...fileList,
            files: [...(fileList.files || [])],
            directories: [...(fileList.directories || [])],
        };
    }

    getMutableFileList() {
        if (this.fileListCache) {
            return this.fileListCache;
        }

        try {
            const fileList = localStorage.getItem(this.FILE_LIST_PATH);
            this.fileListCache = fileList ? JSON.parse(fileList) : this.createEmptyFileList();
            return this.fileListCache;
        } catch (error) {
            console.error('Error reading local file list:', error);
            this.fileListCache = this.createEmptyFileList();
            return this.fileListCache;
        }
    }

    // 更新内存缓存，并尽量持久化到 localStorage
    updateFileListCache(fileList) {
        this.fileListCache = fileList || this.createEmptyFileList();
        const persisted = this.persistFileListCache();

        return {
            cacheUpdated: true,
            persisted,
        };
    }

    persistFileListCache() {
        try {
            localStorage.setItem(this.FILE_LIST_PATH, JSON.stringify(this.fileListCache));
            return true;
        } catch (error) {
            this.handleStoragePersistError(error);
            return false;
        }
    }

    createEmptyFileList() {
        return { files: [], directories: [] };
    }

    handleStoragePersistError(error) {
        console.warn('File list is kept in memory because localStorage persistence failed:', error);

        try {
            localStorage.removeItem(this.FILE_LIST_PATH);
        } catch (removeError) {
            console.warn('Failed to remove stale file list cache:', removeError);
        }

        if (!this.storageWarningShown) {
            this.storageWarningShown = true;
            toast.warning(i18n.global.t('dashboard.fileListMemoryCacheWarning'));
        }
    }

    // 添加新文件到列表
    addFile(newFile) {
        try {
            const fileList = this.getMutableFileList();
            fileList.files.push(newFile);
            return this.updateFileListCache(fileList).cacheUpdated;
        } catch (error) {
            console.error('Error adding file:', error);
            return false;
        }
    }

    // 添加新文件夹
    addFolder(folderName) {
        try {
            const fileList = this.getMutableFileList();
            if (!fileList.directories.includes(folderName)) {
                fileList.directories.push(folderName);
                return this.updateFileListCache(fileList).cacheUpdated;
            }
            return false; // 文件夹已存在
        } catch (error) {
            console.error('Error adding folder:', error);
            return false;
        }
    }

    // 移动文件或文件夹
    moveFile(oldPath, newPath, isFolder = false, currentPath = '') {
        try {
            let fileList = this.getMutableFileList();
            
            if (isFolder) {
                // 更新目录列表
                const oldFolderIndex = fileList.directories.indexOf(oldPath);
                if (oldFolderIndex !== -1) {
                    fileList.directories.splice(oldFolderIndex, 1);
                }

            } else {
                // 移动单个文件
                const fileIndex = fileList.files.findIndex(file => file.name === oldPath);
                if (fileIndex !== -1) {
                    // 从旧位置移除
                    fileList.files.splice(fileIndex, 1);
                }

            }

            // 如果新路径包含当前目录的直接子目录，则添加直接子目录
            if (newPath.startsWith(currentPath)) {
                const pathArray = newPath.substring(currentPath.length).split('/');
                if (pathArray.length > 1) {
                    const newFolder = currentPath + pathArray[0];
                    if (!fileList.directories.includes(newFolder)) {
                        fileList.directories.push(newFolder);
                    }
                }
            }

            return this.updateFileListCache(fileList).cacheUpdated;
        } catch (error) {
            console.error('Error moving file:', error);
            return false;
        }
    }

    // 仅记住当前列表中确认删除的行，不为大目录的每个子文件保留一份记录。
    applyDeletions({ deleted, folderChanges }, { dir = '', recursive }) {
        const page = this.getLocalFileList();
        const until = Date.now() + 120_000;
        const changes = new Map();
        for (const file of page.files) {
            if (deleted.has(file.name)) {
                changes.set(file.name, { until, timestamp: file.metadata?.TimeStamp });
            }
        }
        // 部分成功的目录只扣除已删除的文件数，目录本身仍然可见。
        for (const [folder, change] of folderChanges) {
            if (change.count) changes.set(folder + '/', { ...change, until, version: page.indexLastUpdated });
        }
        this.excludeDeleted(page, { dir, recursive }, changes);
        for (const [key, change] of changes) this.recentDeletes.set(key, change);
        this.updateFileListCache(page);
    }

    // KV 同步期间可能再次收到旧列表。同名新文件的上传时间不同，目录则只过滤删除前的快照。
    excludeDeleted(page, { dir, recursive }, changes) {
        if (!changes.size) return;
        const before = page.files.length;
        let direct = 0;
        page.files = page.files.filter(file => {
            const entry = changes.get(file.name);
            if (!entry || entry.timestamp !== file.metadata?.TimeStamp) return true;
            if (file.name.lastIndexOf('/') + 1 === dir.length) direct++;
            return false;
        });
        const removed = before - page.files.length;
        let nested = 0;
        if (!recursive && page.directories) {
            page.directories = page.directories.filter(folder => {
                const entry = changes.get(folder + '/');
                if (!entry || page.indexLastUpdated > entry.version) return true;
                nested += entry.count;
                return !entry.complete;
            });
            page.directFolderCount = page.directories.length;
        }
        if (removed || nested) {
            page.totalCount = Math.max(page.files.length, page.totalCount - removed - nested);
            page.directFileCount = Math.max(0, page.directFileCount - direct);
            page.returnedCount = page.files.length;
        }
        // 原始分页偏移可能仍包含已删文件。下次补页时从头对齐，避免跨页重复或跳过文件。
        if (removed) page.removedFromPage = (page.removedFromPage || 0) + removed;
    }

    // 从列表中删除文件
    removeFile(fileName) {
        try {
            let fileList = this.getMutableFileList();
            fileList.files = fileList.files.filter(file => file.name !== fileName);
            return this.updateFileListCache(fileList).cacheUpdated;
        } catch (error) {
            console.error('Error removing file:', error);
            return false;
        }
    }

    // 从列表中删除文件夹（同时删除该文件夹下的所有文件）
    removeFolder(folderName) {
        try {
            let fileList = this.getMutableFileList();
            fileList.files = fileList.files.filter(file => !file.name.startsWith(folderName + '/'));
            fileList.directories = fileList.directories.filter(dir => dir !== folderName);
            return this.updateFileListCache(fileList).cacheUpdated;
        } catch (error) {
            console.error('Error removing folder:', error);
            return false;
        }
    }

    // 获取指定目录下的文件和子目录
    getFilesInFolder(folderName) {
        try {
            const fileList = this.getMutableFileList();
            const files = fileList.files.filter(file => file.name.startsWith(folderName + '/'));
            const subdirectories = fileList.directories.filter(dir => dir.startsWith(folderName + '/'));
            return { files, directories: subdirectories };
        } catch (error) {
            console.error('Error getting files in folder:', error);
            return { files: [], directories: [] };
        }
    }

    // 首屏、后台同步和翻页使用同一组筛选条件。
    async requestPage({
        dir = '', search = '', includeTags, excludeTags, filters = {}, recursive,
        start = 0, count = 60, fast, signal
    }) {
        const params = new URLSearchParams({ dir, search: search.trim(), start, count });
        if (recursive) params.set('recursive', 'true');
        if (includeTags) params.set('includeTags', includeTags);
        if (excludeTags) params.set('excludeTags', excludeTags);
        if (fast) params.set('fast', fast);
        for (const key of ['accessStatus', 'listType', 'label', 'fileType', 'channel', 'channelName']) {
            if (filters[key]?.length) params.set(key, filters[key].join(','));
        }
        const response = await fetchWithAuth('/api/manage/list?' + params, { method: 'GET', signal });
        const page = await requireOk(response).json();
        if (fast === 'sync' && page.indexSyncing) return null;
        if (!Array.isArray(page.files)) throw new Error('Invalid file list');
        const now = Date.now();
        for (const [key, entry] of this.recentDeletes) {
            if (entry.until <= now) this.recentDeletes.delete(key);
        }
        this.excludeDeleted(page, { dir, recursive }, this.recentDeletes);
        return page;
    }

    async refreshFileList(query = {}) {
        try {
            const page = await this.requestPage(query);
            if (query.signal?.aborted) return false;
            if (!page.isIndexedResponse) {
                toast.warning(i18n.global.t('dashboard.indexingWarning'));
            }
            return this.updateFileListCache(page).cacheUpdated;
        } catch (error) {
            if (query.signal?.aborted) return false;
            if (error.response) throw error;
            console.error('Error refreshing file list:', error);
            return false;
        }
    }

    async loadMoreFiles(query = {}) {
        const fileList = this.getMutableFileList();
        // 首屏可能是旧快照。此时从头取到目标页，避免把不同版本的列表拼在一起。
        const loaded = fileList.files.length;
        const replace = fileList.indexSyncing || fileList.removedFromPage;
        const start = replace ? 0 : loaded;
        const count = (query.count ?? 60) + (replace ? loaded : 0) + (fileList.removedFromPage || 0);
        const page = await this.requestPage({ ...query, start, count });
        if (query.signal?.aborted || this.fileListCache !== fileList) return false;
        if (replace) return this.updateFileListCache(page).cacheUpdated;
        fileList.files.push(...page.files);
        return this.updateFileListCache(fileList).cacheUpdated;
    }
}

export const fileManager = new FileManager();
