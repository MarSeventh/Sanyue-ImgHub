<template>
    <BaseLogin
        :title="$t('login.adminTitle')"
        :fields="loginFields"
        :submit-text="$t('login.submit')"
        background-key="adminLoginBkImg"
        :is-admin="true"
        :loading="isLoading"
        @submit="handleLogin"
    />
</template>

<script>
import BaseLogin from '@/components/BaseLogin.vue';
import { requestErrorCode, requestErrorMessage } from '@/utils/requestError'
import axios from '@/utils/axios'

export default {
    data() {
        return {
            isLoading: false,
            loginFields: []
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
                    key: 'username',
                    label: this.$t('login.username'),
                    placeholder: this.$t('login.usernamePlaceholder'),
                    type: 'text',
                    icon: 'User'
                },
                {
                    key: 'password',
                    label: this.$t('login.password'),
                    placeholder: this.$t('login.adminPasswordPlaceholder'),
                    type: 'password',
                    showPassword: true,
                    icon: 'Lock'
                }
            ];
        },
        async handleLogin(formData) {
            const { username, password } = formData;
            
            this.isLoading = true;
            
            try {
                const [response] = await Promise.all([
                    axios.post('/api/auth/adminLogin', { username, password }),
                    new Promise(resolve => setTimeout(resolve, 1000))
                ]);
                if (response.data?.success !== true || requestErrorCode(response)) {
                    this.$message.error(requestErrorMessage({ response }, this.$t('request.INVALID_RESPONSE')));
                    return;
                }
                this.$store.commit('setAdminLoggedIn', true);
                await this.$router.push('/dashboard');
            } catch (error) {
                const invalidCredentials = error.response && requestErrorCode(error.response) === 'AUTH_FAILED';
                this.$message.error(invalidCredentials
                    ? this.$t('login.adminFailed')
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
