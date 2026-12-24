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
