import i18n from '@/locales';

// Fetch 和 Axios 都可以返回网关的验证页，不能把它当成图床的登录响应。
export function requestErrorCode(response) {
    const { status, headers } = response;
    if (status === 429) return 'RATE_LIMITED';
    if (headers?.get?.('cf-mitigated') === 'challenge') return 'CHALLENGE';
    if (status === 403) return 'FORBIDDEN';
    if (status >= 500) return 'SERVER_ERROR';
    if (headers?.get?.('content-type')?.includes('text/html')) return 'INVALID_RESPONSE';
    if (status === 401) return 'AUTH_FAILED';
    return '';
}

// 需要单独处理重名、已过期等业务错误的接口仍由调用方读取响应正文。
export function requireOk(response, { allowBusinessErrors = false } = {}) {
    const code = requestErrorCode(response);
    if (code || (!response.ok && !allowBusinessErrors)) {
        const error = new Error('HTTP ' + response.status);
        error.code = code || 'HTTP_ERROR';
        error.response = response;
        throw error;
    }
    return response;
}

export function requestErrorMessage(error, fallback) {
    if (error?.response) {
        const code = requestErrorCode(error.response);
        if (code) return i18n.global.t('request.' + code, { status: error.response.status });
    } else if (error?.isAxiosError || error instanceof TypeError) {
        return i18n.global.t('request.network');
    }
    return fallback;
}

export function showRequestError(notify, error, fallback) {
    // 管理端会话失效由 fetchWithAuth 统一提示并跳转。
    if (error?.code === 'AUTH_FAILED') return;
    const message = requestErrorMessage(error);
    notify.error(message ? { message, grouping: true } : fallback);
}
