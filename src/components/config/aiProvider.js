import { apiJSON } from '@/utils/aiTags';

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
