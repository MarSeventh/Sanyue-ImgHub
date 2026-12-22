import { ElMessage } from 'element-plus'
import i18n from '@/locales'
import { requestErrorCode, requireOk } from '@/utils/requestError'
import store from '@/store'
import router from '@/router'

let isRedirecting = false;

export default async function fetchWithAuth(url, options = {}) {
    const isApiRequest = url.startsWith('/api/');
    // 开发环境下添加 /api 前缀
    url = process.env.NODE_ENV === 'production' ? url : `/api${url}`;

    // 确保包含凭据（HttpOnly Cookie 会自动携带）
    options.credentials = 'include';

    options.headers = {
        ...options.headers,
    };

    const response = await fetch(url, options);

    if (!isApiRequest) return response;

    const errorCode = requestErrorCode(response);
    if (response.ok && errorCode) requireOk(response);
    if (errorCode === 'AUTH_FAILED' && !isRedirecting && router.currentRoute?.value.name !== 'adminLogin') {
        isRedirecting = true;
        store.commit('setAdminLoggedIn', false);
        ElMessage.error({ message: i18n.global.t('request.AUTH_FAILED'), grouping: true });
        router.push('/adminLogin').finally(() => {
            isRedirecting = false;
        });
    }

    return response;
}
