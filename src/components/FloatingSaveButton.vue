<template>
    <transition name="fade-up">
        <div 
            v-show="visible"
            class="floating-save-btn" 
            :class="{ 'is-loading': loading }"
            @click="handleClick"
        >
            <span v-if="dirty" class="unsaved-dot" role="img" :aria-label="$t('floatingSave.unsaved')" />
            <font-awesome-icon v-if="loading" icon="spinner" spin />
            <font-awesome-icon v-else icon="save" />
            <span class="save-text">{{ loading ? $t('floatingSave.saving') : $t('floatingSave.save') }}</span>
        </div>
    </transition>
</template>

<script>
export default {
    name: 'FloatingSaveButton',
    emits: ['click'],
    props: {
        dirty: {
            type: Boolean,
            default: false
        },
        loading: {
            type: Boolean,
            default: false
        },
        show: {
            type: Boolean,
            default: true
        }
    },
    data() {
        return {
            visible: false,
            visibilityTimer: null
        };
    },
    watch: {
        show: {
            immediate: true,
            handler(val) {
                clearTimeout(this.visibilityTimer);
                if (val) {
                    // 延迟显示，等待 Element Plus 加载遮罩淡出动画完成
                    this.visibilityTimer = setTimeout(() => {
                        this.visible = true;
                    }, 600);
                } else {
                    this.visible = false;
                }
            }
        }
    },
    beforeUnmount() {
        clearTimeout(this.visibilityTimer);
    },
    methods: {
        handleClick() {
            if (!this.loading) {
                this.$emit('click');
            }
        }
    }
};
</script>

<style scoped>
.floating-save-btn {
    position: fixed;
    right: var(--floating-btn-right, 24px);
    bottom: var(--floating-btn-bottom, 24px);
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 10px 18px;
    background: var(--primary-color);
    color: var(--floating-btn-color);
    border-radius: 50px;
    cursor: pointer;
    box-shadow: var(--floating-btn-shadow);
    transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
    z-index: 100;
    font-weight: 500;
    font-size: 13px;
    user-select: none;
}

.floating-save-btn:hover {
    box-shadow: var(--floating-btn-shadow-hover);
}

.unsaved-dot {
    position: absolute;
    top: -3px;
    left: -3px;
    width: 10px;
    height: 10px;
    box-sizing: content-box;
    border: 2px solid var(--el-bg-color);
    border-radius: 50%;
    background: var(--el-color-danger);
    pointer-events: none;
}

.floating-save-btn:active {
    transform: translateY(-1px);
    box-shadow: var(--floating-btn-shadow);
}

.floating-save-btn.is-loading {
    cursor: not-allowed;
    opacity: 0.8;
}

.floating-save-btn.is-loading:hover {
    transform: none;
}

.floating-save-btn svg {
    font-size: 14px;
}

/* 进出场位移独立于按压反馈，透明度优先于保存中状态。 */
.fade-up-enter-active {
    transition: opacity 0.3s ease-out, translate 0.3s ease-out;
}

.fade-up-leave-active {
    transition: opacity 0.2s ease-in, translate 0.2s ease-in;
}

.floating-save-btn.fade-up-enter-from {
    opacity: 0;
    translate: 0 20px;
}

.floating-save-btn.fade-up-leave-to {
    opacity: 0;
    translate: 0 10px;
}

/* 移动端适配 */
@media (max-width: 768px) {
    .floating-save-btn {
        right: 16px;
        bottom: 16px;
        padding: 10px 16px;
        font-size: 12px;
    }
    
    .floating-save-btn svg {
        font-size: 12px;
    }
}

@media (max-width: 480px) {
    .floating-save-btn {
        right: 12px;
        bottom: 12px;
        width: 44px;
        height: 44px;
        box-sizing: border-box;
        justify-content: center;
        padding: 0;
        border-radius: 50%;
    }
    
    .save-text {
        display: none;
    }
    
    .floating-save-btn svg {
        font-size: 16px;
    }
}
</style>
