import fetchWithAuth from '@/utils/fetchWithAuth';
import { requireOk, showRequestError } from '@/utils/requestError';

export default {
    data() {
        return { hf: {} };
    },
    computed: {
        isBucket() {
            return this.currentChannel?.storageType === 'bucket';
        },
        hfNewRepo() {
            const original = this.huggingfaceSettings.channels[this.currentChannelIndex];
            return this.editChannel.repo !== original?.repo || this.editChannel.token !== original?.token ||
                (!this.hf.loading && !this.hf.failed && !this.hf.info);
        },
    },
    methods: {
        isHfBucket(endpoint) {
            return /^https:\/\/(?:[\w-]+\.)?s3\.hf\.co(?:\/|$)/i.test(endpoint);
        },
        async readHfResponse(response) {
            if (!response.ok && response.headers.get('content-type')?.includes('application/json')) {
                const { error } = await response.json();
                if (error?.code?.startsWith('HF_')) {
                    throw Object.assign(new Error(error.message), { hfMessage: this.$t('sysUpload.' + error.code) });
                }
            }
            return requireOk(response).json();
        },
        async hfRequest({ name, repo, storageType }, action, confirmation) {
            const response = await fetchWithAuth('/api/manage/sysConfig/huggingface', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name, repo, storageType, action, confirmation }),
                signal: action === 'info' ? this.settingsRequest.signal : undefined,
            });
            return this.readHfResponse(response);
        },
        async loadHfRepo(channel, action = 'info', edit) {
            // 每次打开弹窗使用独立状态，较早的请求不能覆盖新渠道。
            this.hf = { loading: true, info: action === 'refresh' ? this.hf.info : null };
            const state = this.hf;
            try {
                const { info } = await this.hfRequest(channel, action);
                state.info = info;
                if (info && edit && edit.repo === channel.repo && edit.token === channel.token) {
                    edit.isPrivate = info.isPrivate;
                }
                if (info && action === 'refresh') {
                    for (const item of this.huggingfaceSettings.channels) {
                        if (item.repo === channel.repo && (item.storageType || 'dataset') === (channel.storageType || 'dataset')) {
                            item.isPrivate = info.isPrivate;
                        }
                    }
                }
            } catch (error) {
                state.failed = true;
                if (state === this.hf && !this.settingsRequest.signal.aborted) {
                    showRequestError(this.$message, error, error.hfMessage || this.$t('sysUpload.HF_REQUEST'));
                }
            } finally {
                state.loading = false;
            }
        },
        async prepareHfChange({ name, repo, storageType, isPrivate }) {
            const change = { name, repo, storageType };
            if (this.hfNewRepo || !this.hf.info || this.hf.info.isPrivate === isPrivate) return change;
            if (!isPrivate) {
                try {
                    const warning = storageType === 'bucket' ? 'sysUpload.hfBucketPublicWarning' : 'sysUpload.hfPublicWarning';
                    await this.$confirm(this.$t(warning, { repo }), this.$t('sysUpload.hfMakePublic'), {
                        type: 'warning', confirmButtonText: this.$t('sysUpload.hfMakePublic'),
                        cancelButtonText: this.$t('sysUpload.cancel'),
                    });
                } catch { return null; }
            }
            return { ...change, isPrivate };
        },
        async clearHfHistory() {
            const channel = this.currentChannel;
            const state = this.hf;
            const { repo } = channel;
            let confirmation;
            try {
                const result = await this.$prompt(this.$t('sysUpload.hfCleanupWarning', { repo }), this.$t('sysUpload.hfCleanup'), {
                    type: 'warning', inputPlaceholder: repo,
                    inputValidator: value => value === repo || this.$t('sysUpload.hfConfirmName'),
                    confirmButtonText: this.$t('sysUpload.hfCleanup'), confirmButtonClass: 'el-button--danger',
                    cancelButtonText: this.$t('sysUpload.cancel'),
                });
                confirmation = result.value;
            } catch { return; }
            state.clearing = true;
            try {
                await this.hfRequest(channel, 'squash', confirmation);
                this.$message.success(this.$t('sysUpload.hfCleaned'));
            } catch (error) {
                showRequestError(this.$message, error, error.hfMessage || this.$t('sysUpload.HF_REQUEST'));
            } finally {
                state.clearing = false;
            }
        },
    },
};
