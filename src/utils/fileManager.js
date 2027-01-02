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
        this.recentChanges = new Map();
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

    // 只缓存当前列表中确认变更的行。批量操作一个目录时，不逐个保留其子文件。
    applyChanges({ changes, folderChanges }, query) {
        const page = this.getLocalFileList();
        const until = Date.now() + 120_000;
        const updates = new Map();
        for (const file of page.files) {
            if (!changes.has(file.name)) continue;
            const destination = changes.get(file.name);
            updates.set(file.name, { until, destination, timestamp: file.metadata?.TimeStamp });
        }
        for (const [folder, change] of folderChanges) {
            if (change.count) updates.set(folder + '/', { ...change, until, version: page.indexLastUpdated });
        }
        this.reconcilePage(page, query, updates);
        for (const [key, change] of updates) {
            if (change.destination) this.recentChanges.delete(change.destination + (key.endsWith('/') ? '/' : ''));
            this.recentChanges.set(key, change);
        }
        this.updateFileListCache(page);
    }

    // 本地操作和 KV 同步前返回的旧列表使用相同规则。同名新上传的文件保留。
    reconcilePage(page, { dir = '', recursive, search = '' }, changes) {
        if (!changes.size) return;
        const directories = new Set(page.directories);
        const keyword = search.trim().toLowerCase();
        let total = page.totalCount ?? page.files.length;
        let direct = page.directFileCount ?? 0;
        const files = [];
        const addDestination = (target, count) => {
            const child = target.slice(0, target.indexOf('/', dir.length));
            directories.add(child);
            if (page.directoryCounts) {
                const previous = Object.hasOwn(page.directoryCounts, child) ? page.directoryCounts[child] : 0;
                page.directoryCounts[child] = previous + count;
            }
        };
        for (const file of page.files) {
            const entry = changes.get(file.name);
            let target;
            if (entry && entry.timestamp === file.metadata?.TimeStamp) {
                target = entry.destination;
            } else if (recursive && file.name.indexOf('/', dir.length) !== -1) {
                // 从目录视图切换为展开结果时，旧快照里还可能包含已处理目录的子文件。
                const prefix = file.name.slice(0, file.name.indexOf('/', dir.length) + 1);
                const folder = changes.get(prefix);
                if (folder?.complete && page.indexLastUpdated <= folder.version) {
                    target = folder.destination ? folder.destination + '/' + file.name.slice(prefix.length) : null;
                }
            }
            if (target === undefined) {
                files.push(file);
                continue;
            }
            if (file.name.lastIndexOf('/') + 1 === dir.length) direct--;
            if (!target?.startsWith(dir) || (keyword && !target.toLowerCase().includes(keyword)
                && !file.metadata?.FileName?.toLowerCase().includes(keyword))) {
                total--;
                continue;
            }
            // 移入当前目录的子目录时，总数不变。展开搜索结果时直接更新路径。
            const directory = target.slice(0, target.lastIndexOf('/') + 1);
            if (directory === dir) direct++;
            else addDestination(target, 1);
            if (recursive || directory === dir) {
                files.push({ name: target, metadata: { ...file.metadata, Directory: directory } });
            }
        }
        if (!recursive && page.directories) {
            for (const folder of page.directories) {
                const entry = changes.get(folder + '/');
                if (!entry || page.indexLastUpdated > entry.version) continue;
                // 筛选时目录内只有一部分文件匹配，不能扣除整个目录的操作数。
                let count = entry.count;
                if (page.directoryCounts) count = entry.complete ? page.directoryCounts[folder] : 0;
                if (entry.complete) {
                    directories.delete(folder);
                    if (page.directoryCounts) delete page.directoryCounts[folder];
                }
                const target = entry.destination;
                if (target?.startsWith(dir)) {
                    addDestination(target, count);
                } else {
                    total -= count;
                }
            }
        }
        // 旧分页偏移仍可能包含移走或删除的文件，补页时从头对齐。
        const removed = page.files.length - files.length;
        if (removed) page.removedFromPage = (page.removedFromPage || 0) + removed;
        page.files = files;
        page.directories = [...directories];
        page.directFolderCount = directories.size;
        page.directFileCount = Math.max(0, direct);
        page.totalCount = Math.max(files.length, total);
        page.returnedCount = files.length;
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
        start = 0, count = 60, fast, signal, filesOnly, from
    }) {
        const params = new URLSearchParams({ dir, search: search.trim(), start, count });
        if (recursive) params.set('recursive', 'true');
        if (recursive && !filesOnly) params.set('includeDirectories', 'false');
        if (includeTags) params.set('includeTags', includeTags);
        if (excludeTags) params.set('excludeTags', excludeTags);
        if (fast) params.set('fast', fast);
        if (filesOnly) params.set('filesOnly', 'true');
        if (from) {
            params.set('fromId', from.name);
            params.set('fromTime', from.metadata.TimeStamp);
        }
        for (const key of ['accessStatus', 'listType', 'label', 'fileType', 'channel', 'channelName']) {
            if (filters[key]?.length) params.set(key, filters[key].join(','));
        }
        if (!filesOnly && !recursive && (search.trim() || includeTags || excludeTags || Object.values(filters).some(values => values.length))) {
            params.set('directoryCounts', 'true');
        }
        const response = await fetchWithAuth('/api/manage/list?' + params, { method: 'GET', signal });
        const page = await requireOk(response).json();
        if (fast === 'sync' && page.indexSyncing) return null;
        if (!Array.isArray(page.files)) throw new Error('Invalid file list');
        const now = Date.now();
        for (const [key, entry] of this.recentChanges) {
            if (entry.until <= now) this.recentChanges.delete(key);
        }
        this.reconcilePage(page, { dir, recursive, search }, this.recentChanges);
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
        const loaded = fileList.files.length;
        const count = query.count ?? 60;
        // 同步中或删除后需要从头对齐，避免把不同版本的列表拼在一起。
        const reload = async () => {
            const page = await this.requestPage({ ...query, start: 0, count: loaded + count + (fileList.removedFromPage || 0) });
            if (query.signal?.aborted || this.fileListCache !== fileList) return false;
            return this.updateFileListCache(page).cacheUpdated;
        };
        if (fileList.indexSyncing || fileList.removedFromPage) return reload();

        // 保留上一页末行作为校验。支持游标的数据库可直接定位，其余后端仍按偏移分页。
        const last = fileList.files.at(-1);
        const from = last?.metadata?.TimeStamp ? last : null;
        const overlap = from ? 1 : 0;
        const page = await this.requestPage({
            ...query, filesOnly: true, from, start: loaded - overlap, count: count + overlap
        });
        if (query.signal?.aborted || this.fileListCache !== fileList) return false;
        if (from && (page.files[0]?.name !== from.name || page.files[0].metadata.TimeStamp !== from.metadata.TimeStamp)) {
            return reload();
        }
        const available = query.recursive ? fileList.totalCount : fileList.directFileCount;
        const incoming = page.files.slice(overlap);
        if (page.removedFromPage || incoming.length < Math.min(count, available - loaded)) return reload();
        fileList.files.push(...incoming);
        return this.updateFileListCache(fileList).cacheUpdated;
    }
}

export const fileManager = new FileManager();
