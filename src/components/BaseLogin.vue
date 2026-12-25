<template>
    <div class="login viewport-page landing-page">
        <ToggleDark class="toggle-dark" data-entry="down" data-entry-group="login-tools"/>
        <LanguageSwitcher class="language-switcher" data-entry="down" data-entry-group="login-tools"/>
        <Logo class="landing-logo" position="static" />
        <div class="login-container landing-main" data-entry="up">
            <h1 class="login-title" tabindex="0">{{ title }}</h1>
            
            <!-- 动态渲染输入字段 -->
            <div v-for="field in fields" :key="field.key" class="input-container">
                <label class="input-name" :for="field.key">{{ field.label }}</label>
                <el-input
                    :id="field.key"
                    v-model="formData[field.key]"
                    :placeholder="field.placeholder"
                    :type="field.type || 'text'"
                    :show-password="field.showPassword"
                    class="password-input"
                    :enterkeyhint="field.type === 'password' ? 'go' : undefined"
                    @keyup.enter="handleSubmit"
                >
                    <template #prefix v-if="field.icon">
                        <el-icon class="el-input__icon"><component :is="field.icon" /></el-icon>
                    </template>
                </el-input>
            </div>
            
            <el-button 
                class="submit" 
                :class="{ 'is-loading': loading }"
                type="primary" 
                @click="handleSubmit"
                :disabled="loading"
            >
                <div v-if="loading" class="loading-ring"></div>
                <span v-else>{{ computedSubmitText }}</span>
            </el-button>
        </div>
        <Footer />
    </div>
</template>

<script>
import Footer from '@/components/Footer.vue';
import ToggleDark from '@/components/ToggleDark.vue';
import LanguageSwitcher from '@/components/LanguageSwitcher.vue';
import Logo from '@/components/Logo.vue';
import backgroundManager from '@/mixins/backgroundManager';

export default {
    name: 'BaseLogin',
    mixins: [backgroundManager],
    props: {
        // 页面标题
        title: {
            type: String,
            required: true
        },
        // 输入字段配置
        fields: {
            type: Array,
            required: true,
            // fields 格式: [{ key: 'username', label: '用户名', placeholder: '请输入用户名', type: 'text', showPassword: false }]
        },
        // 提交按钮文本
        submitText: {
            type: String,
            default: ''
        },
        // 背景图配置键名
        backgroundKey: {
            type: String,
            required: true
        },
        // 是否为管理端登录（影响背景样式）
        isAdmin: {
            type: Boolean,
            default: false
        },
        // 是否正在加载
        loading: {
            type: Boolean,
            default: false
        }
    },
    data() {
        return {
            formData: {}
        }
    },
    computed: {
        computedSubmitText() {
            return this.submitText || this.$t('login.submit');
        }
    },
    components: {
        Footer,
        ToggleDark,
        LanguageSwitcher,
        Logo
    },
    mounted() {
        // 初始化表单数据
        this.initFormData();
        // 初始化背景图
        this.initializeBackground(this.backgroundKey, '.login', !this.isAdmin, true);
    },
    methods: {
        initFormData() {
            // 根据字段配置初始化表单数据
            const newFormData = {};
            this.fields.forEach(field => {
                newFormData[field.key] = '';
            });
            this.formData = newFormData;
        },
        handleSubmit() {
            if (this.loading) return;
            // 触发父组件的提交事件，传递表单数据
            this.$emit('submit', { ...this.formData });
        }
    }
}
</script>

<style scoped>
.login {
    background: var(--admin-container-bg-color, var(--bg-color));
}

.login-title {
    font-size: 2.3rem;
    margin-bottom: 15px;
    max-width: 100%;
    overflow-wrap: anywhere;
    color: var(--login-title-color);
    font-family: 'Pacifico', 'Noto Sans SC', sans-serif;
    cursor: pointer;
    transition: all 0.3s ease;
    letter-spacing: 2px;
}

.login-title:hover,
.login-title:focus {
    text-shadow: 0 0 10px var(--login-title-glow-color, rgba(52, 152, 219, 0.5));
}

.login-container {
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    min-height: auto;
    height: auto;
    width: 600px;
    border-radius: 12px;
    box-shadow: var(--login-container-box-shadow);
    background-color: var(--glass-bg) !important;
    backdrop-filter: blur(20px) saturate(1.4);
    -webkit-backdrop-filter: blur(20px) saturate(1.4);
    border: 1px solid var(--glass-border);
    transition: box-shadow 0.3s ease;
    padding: 40px 0;
    gap: 20px;
    position: relative;
    z-index: 101;
}

.login-container:hover {
    box-shadow: var(--login-container-hover-box-shadow);
}

.input-container {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    width: 80%;
    margin-bottom: 15px;
    position: relative;
    gap: 8px;
}

.input-name {
    font-size: 0.95rem;
    font-weight: 600;
    color: var(--login-title-color);
    text-align: left;
    transition: all 0.3s ease;
    letter-spacing: 0.5px;
    position: relative;
    display: flex;
    align-items: center;
    justify-content: flex-start;
    padding-left: 2px;
}

.input-name::after {
    content: '';
    position: absolute;
    left: 0;
    bottom: -2px;
    width: 100%;
    height: 2px;
    background: var(--login-input-underline-color, #5b9bd3);
    transform: scaleX(0);
    transform-origin: left;
    transition: transform 0.3s ease;
    border-radius: 1px;
}

.input-container:focus-within .input-name::after,
.input-container:hover .input-name::after {
    transform: scaleX(1);
}

.input-container:focus-within .input-name,
.input-container:hover .input-name {
    color: var(--login-input-label-focus-color, #5b9bd3);
}

.submit {
    margin-bottom: 10px;
    width: 50%;
    height: 48px;
    font-size: 1.1rem;
    font-weight: 600;
    letter-spacing: 2px;
    border-radius: 12px;
    background-color: var(--primary-color);
    transition: all 0.4s cubic-bezier(0.4, 0, 0.2, 1);
    border: none;
    overflow: hidden;
    position: relative;
    padding: 0;
    display: flex;
    justify-content: center;
    align-items: center;
}

.submit.is-loading {
    width: 48px;
    border-radius: 50%;
    background-color: transparent !important;
    box-shadow: none !important;
    pointer-events: none;
}

/* Custom Ring Spinner */
.loading-ring {
    display: inline-block;
    width: 34px;
    height: 34px;
    border: 4px solid transparent;
    border-radius: 50%;
    border-top-color: var(--login-title-color, #ffffff);
    animation: spin 1s ease-in-out infinite;
    box-sizing: border-box;
}

@keyframes spin {
    to { transform: rotate(360deg); }
}

@media (hover: hover) and (pointer: fine) {
    .submit:not(.is-loading):hover {
        transform: scale(1.05);
    }
}

.submit:disabled {
    cursor: default;
    transform: none;
}

.password-input {
    width: 100%;
    height: 50px;
    position: relative;
}

.password-input:deep(.el-input__prefix) {
    color: var(--login-input-icon-color, #59636E);
    font-size: 1rem;
    transition: color 0.3s ease;
}

.password-input:deep(.el-input__wrapper):focus-within .el-input__prefix {
    color: var(--login-input-label-focus-color, #5b9bd3);
}

.password-input:deep(.el-input__wrapper) {
    border-radius: 12px;
    background-color: var(--password-input-bg-color);
    border: 1px solid var(--glass-border);
    box-shadow: none;
    padding: 12px 16px;
    transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
    position: relative;
    overflow: hidden;
}

.password-input:deep(.el-input__wrapper)::before {
    content: '';
    position: absolute;
    top: 0;
    left: -100%;
    width: 100%;
    height: 100%;
    background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.2), transparent);
    transition: left 0.5s;
}

.password-input:deep(.el-input__wrapper):hover::before {
    left: 100%;
}

.password-input:deep(.el-input__wrapper):hover {
    box-shadow: none;
    border-color: var(--login-input-underline-color, #5b9bd3);
}

.password-input:deep(.el-input__wrapper):focus-within {
    border-color: var(--login-input-underline-color, #5b9bd3);
    box-shadow: none;
}

.password-input:deep(.el-input__inner) {
    color: var(--text-color, var(--login-input-text-color, #333));
    font-size: 1rem;
    font-weight: 500;
    background: transparent;
    border: none;
    box-shadow: none;
}

/* 深色模式下输入文字颜色增强 */
[data-theme="dark"] .password-input:deep(.el-input__inner),
.dark .password-input:deep(.el-input__inner) {
    color: var(--text-color, #ffffff) !important;
}

.password-input:deep(.el-input__inner)::placeholder {
    color: var(--placeholder-color, var(--text-color-secondary, rgba(150, 150, 150, 0.8)));
    font-weight: 400;
    transition: opacity 0.3s ease;
}

.password-input:deep(.el-input__wrapper):focus-within .el-input__inner::placeholder {
    opacity: 0.7;
}

.password-input:deep(.el-input__suffix) {
    color: var(--icon-color, #666);
}

.password-input:deep(.el-input__suffix-inner) {
    transition: color 0.3s ease;
}

.password-input:deep(.el-input__wrapper):hover .el-input__suffix-inner {
    color: var(--login-input-label-focus-color, #5b9bd3);
}

@media (max-width: 768px), (pointer: coarse) and (max-height: 500px) {
    .login-container {
        box-sizing: border-box;
        width: min(360px, 88%);
        padding: 26px clamp(18px, 6vw, 26px);
        gap: 18px;
        border-radius: 16px;
    }
    .login-title {
        margin: 0 0 2px;
        font-size: clamp(1.125rem, 5.2vw, 1.375rem);
        line-height: 1.45;
        font-weight: 600;
        font-synthesis: none;
        letter-spacing: 0.02em;
        text-wrap: balance;
    }
    .login-title:lang(en) {
        font-family: inherit;
        letter-spacing: normal;
    }
    .input-container {
        width: 100%;
        gap: 6px;
        margin: 0;
    }
    .input-name {
        font-size: 0.8125rem;
        line-height: 1.4;
        letter-spacing: normal;
    }
    .password-input,
    .submit {
        height: 44px;
    }
    .password-input:deep(.el-input__wrapper) {
        padding: 0 12px;
    }
    .submit {
        margin: 2px 0 0;
        width: 100%;
        font-size: 1rem;
        letter-spacing: 0.04em;
    }
    .submit.is-loading {
        width: 44px;
    }
}

@media (pointer: coarse) and (max-height: 500px) {
    .login-container {
        padding-block: 16px;
        gap: 12px;
    }
}

@media (pointer: coarse) and (min-width: 640px) and (max-height: 500px) {
    .login-container {
        max-width: calc(100% - 200px);
    }
}

.toggle-dark {
    position: absolute;
    top: var(--tools-top);
    right: calc(30px + env(safe-area-inset-right));
    border: 1px solid var(--glass-border);
    transition: background-color 0.25s ease, border-color 0.25s ease, transform 0.25s ease;
    background-color: var(--glass-bg);
    box-shadow: none;
    border-radius: 12px;
}
.toggle-dark:hover {
    transform: scale(1.05);
    border-color: var(--glass-border-hover);
}
.language-switcher {
    position: absolute;
    top: var(--tools-top);
    right: calc(80px + env(safe-area-inset-right));
    transition: background-color 0.25s ease, border-color 0.25s ease, transform 0.25s ease;
    background-color: var(--glass-bg);
    box-shadow: none;
    border: 1px solid var(--glass-border);
    border-radius: 12px;
    width: 2.5rem;
    height: 2.5rem;
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 100;
}
@media (max-width: 768px), (pointer: coarse) and (max-height: 500px) {
    .toggle-dark,
    .language-switcher {
        box-sizing: border-box;
        width: 2rem;
        height: 2rem;
    }
    .toggle-dark {
        right: calc(18px + env(safe-area-inset-right));
    }
    .language-switcher {
        right: calc(60px + env(safe-area-inset-right));
    }
}
.language-switcher:hover {
    transform: scale(1.05);
    border-color: var(--glass-border-hover);
}

.toggle-dark,
.language-switcher {
    backdrop-filter: blur(20px) saturate(1.4);
    -webkit-backdrop-filter: blur(20px) saturate(1.4);
}
</style>
