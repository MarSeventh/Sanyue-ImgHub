import fetchWithAuth from '@/utils/fetchWithAuth';
import { requireOk, requestErrorMessage } from '@/utils/requestError';

export default {
    data() {
        return { loading: true, loadError: '', settingsRequest: new AbortController() };
    },
    beforeUnmount() {
        // 切换页面时只取消读取，保存请求独立完成。
        this.settingsRequest.abort();
    },
    methods: {
        async loadInitialSettings(section, apply) {
            const { signal } = this.settingsRequest;
            try {
                const response = await fetchWithAuth('/api/manage/sysConfig/' + section, { signal });
                const data = await requireOk(response).json();
                await apply(data);
            } catch (error) {
                if (!signal.aborted) {
                    this.loadError = requestErrorMessage(error, this.$t('request.loadFailed'));
                }
            } finally {
                this.loading = false;
            }
        }
    }
};
