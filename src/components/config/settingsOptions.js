export const settingsTabs = [
    { id: 'status', title: 'sysConfigTabs.systemStatus' },
    { id: 'upload', title: 'sysConfigTabs.uploadSettings' },
    { id: 'security', title: 'sysConfigTabs.securitySettings' },
    { id: 'page', title: 'sysConfigTabs.pageSettings' },
    { id: 'ai', title: 'sysAI.title' },
    { id: 'others', title: 'sysConfigTabs.otherSettings' }
];

export const uploadChannels = [
    { value: 'telegram', label: 'Telegram' },
    { value: 'cfr2', label: 'CloudFlare R2' },
    { value: 's3', label: 'S3' },
    { value: 'discord', label: 'Discord' },
    { value: 'huggingface', label: 'HuggingFace' },
    { value: 'webdav', label: 'WebDAV' }
];

// 网页设置的实际字段由接口返回，搜索和首次加载共用本地的字段顺序和标签。
function pageFields(...fields) {
    return fields.map(field => {
        const item = typeof field === 'string' ? { id: field } : field;
        return { ...item, label: 'settingsSearch.page.' + item.id };
    });
}

export const pageSettingGroups = {
    global: pageFields(
        'siteTitle', 'siteIcon', 'defaultLanguage', 'ownerName', 'logoUrl', 'logoLink',
        { id: 'wallpaperEnabled', type: 'boolean' }, 'bkInterval', 'bkOpacity', 'urlPrefix',
        { id: 'assetCdn', type: 'boolean', aliases: '资源加速 CDN加速 jsdelivr' },
        { id: 'assetCdnProvider', parent: 'assetCdn' }
    ),
    client: pageFields(
        { id: 'announcement', type: 'textarea' }, { id: 'showDirectorySuggestions', type: 'boolean' },
        'defaultUploadChannel', 'defaultChannelName', 'defaultUploadFolder', 'defaultUploadNameType',
        { id: 'defaultConvertToWebp', type: 'boolean' }, { id: 'defaultCustomerCompress', type: 'boolean' },
        'defaultCompressBar', 'defaultCompressQuality', 'loginBkImg', 'uploadBkImg', 'footerLink',
        { id: 'disableFooter', type: 'boolean' }
    ),
    admin: pageFields('adminLoginBkImg', 'adminBkImg')
};

export const imageFeatures = [
    {
        key: 'image.tags', title: 'sysAI.tagging', enable: 'sysAI.enableTagging',
        auto: 'autoTagOnUpload', language: 'sysAI.language',
        promptTitle: 'sysAI.tagPrompt', variables: '{language} {maxTags} {preferredTags}'
    },
    {
        key: 'image.description', title: 'sysAI.description', enable: 'sysAI.enableDescription', hint: 'sysAI.descriptionHint',
        auto: 'autoDescribeOnUpload', language: 'sysAI.descriptionLanguage',
        promptTitle: 'sysAI.descriptionPrompt', variables: '{language}'
    },
    { key: 'image.ocr', title: 'sysAI.ocr', enable: 'sysAI.enableOCR', hint: 'sysAI.ocrHint', promptTitle: 'sysAI.ocrPrompt' }
];
