<template>
    <BaseLogin
        :title="loginTitle"
        :fields="loginFields"
        :submit-text="$t(methodError ? 'common.retry' : 'login.submit')"
        background-key="loginBkImg"
        :is-admin="false"
        :loading="checkingMethods || isLoading"
        @submit="handleLogin"
    >
        <template #methods>
            <span v-if="methodError" role="alert">{{ methodError }}</span>
            <el-radio-group v-else-if="accountLoginEnabled && authCodeEnabled" v-model="loginMode"
                :aria-label="$t('login.method')" :disabled="isLoading">
                <el-radio-button value="account">{{ $t('login.account') }}</el-radio-button>
                <el-radio-button value="code">{{ $t('login.sharedCode') }}</el-radio-button>
            </el-radio-group>
        </template>
    </BaseLogin>
</template>

<script>
import { requestErrorCode, requestErrorMessage } from '@/utils/requestError'
import axios from '@/utils/axios'
import { mapGetters } from 'vuex'
import BaseLogin from '@/components/BaseLogin.vue'

export default {
    data() {
        return {
            isLoading: false,
            checkingMethods: true,
            methodError: '',
            accountLoginEnabled: false,
            authCodeEnabled: true,
            loginMode: 'code'
        }
    },
    computed: {
        ...mapGetters(['userConfig']),
        customOwnerName() {
            const name = this.userConfig?.ownerName
            return typeof name === 'string' || (typeof name === 'number' && Number.isFinite(name))
                ? String(name).trim()
                : ''
        },
        loginTitle() {
            return this.$t(this.customOwnerName ? 'login.customTitle' : 'login.title', {
                owner: this.customOwnerName || 'Sanyue'
            })
        },
        loginFields() {
            if (this.checkingMethods || this.methodError) return [];
            const account = this.loginMode === 'account';
            const fields = [];
            if (account) {
                fields.push({
                    key: 'username',
                    label: this.$t('login.username'),
                    placeholder: this.$t('login.usernamePlaceholder'),
                    icon: 'User'
                });
            }
            fields.push({
                key: 'password',
                label: this.$t(account || !this.accountLoginEnabled ? 'login.password' : 'login.sharedCode'),
                placeholder: this.$t(account ? 'login.adminPasswordPlaceholder' : 'login.passwordPlaceholder'),
                type: 'password',
                showPassword: true,
                icon: 'Lock'
            });
            return fields;
        }
    },
    components: {
        BaseLogin
    },
    created() {
        this.loadLoginMethods();
    },
    methods: {
        async loadLoginMethods() {
            this.checkingMethods = true;
            this.methodError = '';
            try {
                const response = await axios.get('/api/auth/sessionCheck', { withCredentials: true });
                const data = response.data;
                if (requestErrorCode(response) || typeof data?.userRequired !== 'boolean') {
                    throw Object.assign(new Error('Invalid session response'), { response });
                }
                this.accountLoginEnabled = data.accountLoginEnabled === true;
                this.authCodeEnabled = !this.accountLoginEnabled || data.authCodeEnabled === true;
                this.loginMode = this.accountLoginEnabled ? 'account' : 'code';
            } catch (error) {
                this.methodError = requestErrorMessage(error, this.$t('request.checkFailed'));
            } finally {
                this.checkingMethods = false;
            }
        },
        async handleLogin(formData) {
            if (this.isLoading || this.checkingMethods) return;
            if (this.methodError) return this.loadLoginMethods();
            const account = this.loginMode === 'account';
            const { username = '', password = '' } = formData;
            if (account && (!username.trim() || !password)) {
                this.$message.error(this.$t('login.adminFailed'));
                return;
            }
            const credentials = account ? { username: username.trim(), password } : { authCode: password };
            this.isLoading = true;
            
            try {
                const [response] = await Promise.all([
                    axios.post('/api/auth/login', credentials),
                    new Promise(resolve => setTimeout(resolve, 500))
                ]);
                if (response.data !== 'Login success' || requestErrorCode(response)) {
                    this.$message.error(requestErrorMessage({ response }, this.$t('request.INVALID_RESPONSE')));
                    return;
                }
                this.$store.commit('setUserLoggedIn', true);
                const failure = await this.$router.push('/');
                if (!failure) this.$message.success(this.$t('login.success'));
            } catch (error) {
                const invalidCredentials = error.response && requestErrorCode(error.response) === 'AUTH_FAILED';
                this.$message.error(invalidCredentials
                    ? this.$t(account ? 'login.adminFailed' : 'login.failed')
                    : requestErrorMessage(error, this.$t('login.serverError')));
            } finally {
                this.isLoading = false;
            }
        }
    }
}
</script>

<style scoped>
</style>
