<template>
    <BaseLogin
        :title="loginTitle"
        :fields="loginFields"
        :submit-text="$t('login.submit')"
        background-key="loginBkImg"
        :is-admin="false"
        :loading="isLoading"
        @submit="handleLogin"
    />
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
            loginFields: []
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
        }
    },
    components: {
        BaseLogin
    },
    created() {
        this.updateLoginFields();
    },
    watch: {
        '$i18n.locale'() {
            this.updateLoginFields();
        }
    },
    methods: {
        updateLoginFields() {
            this.loginFields = [
                {
                    key: 'password',
                    label: this.$t('login.password'),
                    placeholder: this.$t('login.passwordPlaceholder'),
                    type: 'password',
                    showPassword: true,
                    icon: 'Lock'
                }
            ];
        },
        async handleLogin(formData) {
            const { password } = formData;
            
            this.isLoading = true;
            
            try {
                const [response] = await Promise.all([
                    axios.post('/api/auth/login', { authCode: password }),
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
                    ? this.$t('login.failed')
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
