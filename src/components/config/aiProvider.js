import { apiJSON } from '@/utils/aiTags';

export const providerProtocols = {
    'openai-compatible': 'OpenAI Chat Completions',
    'openai-responses': 'OpenAI Responses',
    anthropic: 'Anthropic Messages'
};

// 供应商单独保存时，分别检查已保存的设置和页面上还未保存的选择。
export function providerImpact(config, providerId, availableModels) {
    const tagging = config.capabilities['image.tags'];
    const belongsToProvider = id => config.models.some(model => model.id === id && model.providerId === providerId);
    const clearDefault = belongsToProvider(config.defaultModelId) && !availableModels.some(model => model.id === config.defaultModelId);
    const selectedId = tagging.modelId || config.defaultModelId;
    const loseVision = belongsToProvider(selectedId) && !availableModels.some(model => model.id === selectedId && model.vision);
    return { clearDefault, loseVision };
}

export function applyProviderImpact(config, { clearDefault, loseVision }) {
    if (clearDefault) config.defaultModelId = '';
    if (loseVision) {
        const tagging = config.capabilities['image.tags'];
        tagging.modelId = '';
        tagging.enabled = false;
    }
}

export function newId(prefix) {
    const id = globalThis.crypto?.randomUUID?.().replace(/-/g, '') || Date.now().toString(36) + Math.random().toString(36).slice(2);
    return prefix + id;
}

// 测试只需要当前供应商和模型，其他未完成的设置不应影响连接测试。
export function testConnection(provider, model, execution, signal) {
    const config = { providers: [provider], models: [model], execution, enabled: false };
    return apiJSON('/api/manage/ai/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ config, modelId: model.id }),
        signal
    });
}
