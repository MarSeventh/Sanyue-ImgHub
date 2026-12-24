import { settingsTabs, uploadChannels, imageFeatures } from './settingsOptions';

// 只索引名称和同义词，不读取配置值。id 对应页面的 data-setting，控制显示的父项排在子项之前。
const entries = [];
function group(tab, section, fields) {
    for (const field of fields) {
        const item = typeof field === 'string' ? { id: field } : field;
        entries.push({ tab, section, ...item });
    }
}

group('status', 'sysStatus.systemOverview', [
    'sysStatus.systemOverview', 'sysStatus.totalFiles', 'sysStatus.indexUpdateTime', 'sysStatus.systemVersion',
    'sysStatus.uploadTrend', 'sysStatus.channelDistribution', 'sysStatus.fileStatusDistribution'
]);
group('status', 'sysStatus.systemMaintenance', [
    'sysStatus.systemMaintenance', 'sysStatus.rebuildIndex', 'sysStatus.backupData', 'sysStatus.restoreData',
    { id: 'sysStatus.dupScan', aliases: '去重 dedup duplicate' }
]);

group('upload', 'sysUpload.title', [
    { id: 'sysUpload.title', aliases: '存储 添加渠道 负载均衡 storage load balance' },
    ...uploadChannels.map(({ value, label }) => ({ id: value, name: label }))
]);
group('upload', 'fileFormat.title', [
    'fileFormat.title',
    { id: 'fileFormat.mode', aliases: '黑名单 白名单 blacklist whitelist' },
    'fileFormat.groups',
    { id: 'fileFormat.allowed', label: 'settingsSearch.extensions', aliases: '允许 禁止 扩展名 后缀 allowed blocked suffix' }
]);
group('upload', 'fileExpiry.title', [
    { id: 'fileExpiry.title', aliases: 'TTL 过期时间 expiration' },
    'fileExpiry.options', 'fileExpiry.defaultExpire', 'fileExpiry.allowCustom',
    { id: 'fileExpiry.cleanup', aliases: '过期清理 定时任务 cron' }
]);

group('security', 'sysSecurity.authManagement', [
    'sysSecurity.authManagement', 'sysSecurity.userAuth', { id: 'sysSecurity.uploadPassword', aliases: '上传码' },
    'sysSecurity.adminAuth', { id: 'sysSecurity.adminUsername', aliases: '管理员 账号 admin' },
    { id: 'sysSecurity.adminPassword', aliases: '管理密码 管理员密码 admin password' },
    { id: 'sysSecurity.apiTokenManagement', aliases: '令牌 权限' }
]);
group('security', 'sysSecurity.uploadManagement', ['sysSecurity.uploadManagement']);
group('security', 'sysSecurity.imageReview', [
    { id: 'sysSecurity.imageReview', aliases: '审核 鉴黄 NSFW' }, 'sysSecurity.enableReview', 'sysSecurity.reviewChannel',
    { id: 'sysSecurity.apiKey', parent: 'sysSecurity.reviewChannel' },
    { id: 'sysSecurity.apiPath', parent: 'sysSecurity.reviewChannel' }
]);
group('security', 'sysSecurity.uploadIpManagement', [
    'sysSecurity.uploadIpManagement', 'sysSecurity.recordUploadIp',
    { id: 'sysSecurity.ipQuery', aliases: 'IP归属地 geolocation', parent: 'sysSecurity.recordUploadIp' },
    { id: 'sysSecurity.ipQueryChannel', parent: 'sysSecurity.ipQuery' },
    { id: 'ipQueryPath', label: 'sysSecurity.apiPath', parent: 'sysSecurity.ipQueryChannel' },
    { id: 'sysSecurity.queryParams', parent: 'sysSecurity.ipQueryChannel' },
    { id: 'sysSecurity.responseFields', parent: 'sysSecurity.ipQueryChannel' }
]);
group('security', 'sysSecurity.accessManagement', [
    'sysSecurity.accessManagement', 'sysSecurity.domainFilter', { id: 'sysSecurity.allowedDomains', aliases: '防盗链 referer' },
    'sysSecurity.whiteListMode', 'sysSecurity.imageTransform',
    { id: 'sysSecurity.imageTransformAllowedSizes', parent: 'sysSecurity.imageTransform' }
]);
group('security', 'sysSecurity.sessionSecurityPolicy', [
    'sysSecurity.sessionSecurityPolicy', 'sysSecurity.secureMode', 'sysSecurity.userSessionMaxAge', 'sysSecurity.adminSessionMaxAge'
]);

// 网页设置的标签随该页接口返回，搜索时只用本地翻译，按接口字段 ID 定位。
function pageGroup(section, ids) {
    group('page', 'settingsSearch.page.' + section, ids.map(id => ({ id, label: 'settingsSearch.page.' + id })));
}
pageGroup('global', [
    'siteTitle', 'siteIcon', 'defaultLanguage', 'ownerName', 'logoUrl', 'logoLink',
    'wallpaperEnabled', 'bkInterval', 'bkOpacity', 'urlPrefix'
]);
group('page', 'settingsSearch.page.global', [
    { id: 'assetCdn', label: 'settingsSearch.page.assetCdn', aliases: '资源加速 CDN加速 jsdelivr' },
    { id: 'assetCdnProvider', label: 'settingsSearch.page.assetCdnProvider', parent: 'assetCdn' }
]);
pageGroup('client', [
    'announcement', 'showDirectorySuggestions', 'defaultUploadChannel', 'defaultChannelName', 'defaultUploadFolder',
    'defaultUploadNameType', 'defaultConvertToWebp', 'defaultCustomerCompress', 'defaultCompressBar',
    'defaultCompressQuality', 'loginBkImg', 'uploadBkImg', 'footerLink', 'disableFooter'
]);
pageGroup('admin', ['adminLoginBkImg', 'adminBkImg']);

group('ai', 'sysAI.general', [
    'sysAI.general', { id: 'sysAI.enable', name: 'AI', aliases: '启用 AI 开启AI Enable AI' }, { id: 'sysAI.providers', aliases: '供应商 模型 API Key Base URL OpenAI Anthropic Responses' },
    'sysAI.defaultModel'
]);
group('ai', 'sysAI.advanced', [
    { id: 'sysAI.advanced' }, { id: 'sysAI.outputTokens' }, { id: 'sysAI.jsonMode', aliases: '原生 JSON' },
    { id: 'sysAI.timeout' }, { id: 'sysAI.batchSize' }, { id: 'sysAI.concurrency', aliases: 'concurrency' }
].map(field => ({ ...field, expand: 'sysAI.advanced' })));

const featureFields = {
    'image.tags': ['sysAI.maxTags', 'sysAI.vocabulary'],
    'image.description': ['sysAI.maxDescriptionLength']
};
for (const { title, key, auto, language, promptTitle } of imageFeatures) {
    const fields = [auto && 'sysAI.' + auto, language, ...(featureFields[key] || [])].filter(Boolean);
    group('ai', title, [
        { id: title, parent: 'sysAI.enable', aliases: key.split('.')[1] },
        { id: key, label: 'sysAI.models', parent: title },
        ...fields.map(id => ({ id, parent: title })),
        { id: promptTitle, parent: title, expand: promptTitle }
    ]);
}

group('others', 'sysOthers.remoteTelemetry', ['sysOthers.remoteTelemetry']);
group('others', 'sysOthers.cloudflareApiToken', [
    'sysOthers.cloudflareApiToken', 'sysOthers.zoneId', 'sysOthers.accountEmail', 'settingsSearch.apiKey'
]);
group('others', 'sysOthers.randomImageApi', ['sysOthers.randomImageApi', 'sysOthers.directory']);
group('others', 'sysOthers.publicBrowse', ['sysOthers.publicBrowse', 'sysOthers.openDirectory']);
group('others', 'sysOthers.webdav', [
    'sysOthers.webdav', 'sysOthers.webdavUsername', 'sysOthers.webdavPassword', 'sysOthers.webdavUploadChannel',
    { id: 'sysOthers.webdavChannelName', parent: 'sysOthers.webdavUploadChannel' }
]);

export function buildSearchIndex(i18n) {
    const other = i18n.locale === 'en' ? 'zh-CN' : 'en';
    const index = new Map();
    for (const entry of entries) {
        const tab = settingsTabs.find(item => item.id === entry.tab);
        const label = entry.label || entry.id;
        const title = entry.name || i18n.t(label);
        const alternate = entry.name || i18n.t(label, other);
        const path = [tab.title, entry.section].filter(key => key !== label);
        const breadcrumb = path.map(key => i18n.t(key)).join(' / ');
        const keywords = [title, alternate, entry.aliases, breadcrumb, ...path.map(key => i18n.t(key, other))];
        index.set(entry.id, {
            ...entry, title, alternate, breadcrumb,
            parent: index.get(entry.parent),
            keywords: keywords.join(' ').toLowerCase()
        });
    }
    return [...index.values()];
}

export function searchSettings(index, query) {
    const term = query.trim().toLowerCase();
    if (!term) return [];
    const words = term.split(/\s+/);
    function rank(item) {
        const title = item.title.toLowerCase();
        const alternate = item.alternate.toLowerCase();
        if (title === term || alternate === term || item.aliases?.toLowerCase() === term) return 0;
        if (title.includes(term) || alternate.includes(term)) return 1;
        return 2;
    }
    return index.filter(item => words.every(word => item.keywords.includes(word)))
        .sort((a, b) => rank(a) - rank(b));
}
