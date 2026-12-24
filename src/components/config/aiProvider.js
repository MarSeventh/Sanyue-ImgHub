import { apiJSON } from '@/utils/ai';

export const providerProtocols = {
    'openai-compatible': 'OpenAI Chat Completions',
    'openai-responses': 'OpenAI Responses',
    anthropic: 'Anthropic Messages'
};

// 供应商单独保存时，分别检查已保存的设置和页面上还未保存的选择。
export function providerImpact(config, providerId, availableModels) {
    const belongsToProvider = id => config.models.some(model => model.id === id && model.providerId === providerId);
    const clearDefault = belongsToProvider(config.defaultModelId) && !availableModels.some(model => model.id === config.defaultModelId);
    const affected = Object.keys(config.capabilities).filter(key => {
        const id = config.capabilities[key].modelId || config.defaultModelId;
        return belongsToProvider(id) && !availableModels.some(model => model.id === id && model.vision);
    });
    return { clearDefault, affected };
}

export function applyProviderImpact(config, { clearDefault, affected }) {
    if (clearDefault) config.defaultModelId = '';
    for (const key of affected) {
        config.capabilities[key].modelId = '';
        config.capabilities[key].enabled = false;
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
