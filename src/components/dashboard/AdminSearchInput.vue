<template>
    <div class="search-card" :class="{ 'is-settings-open': expanded }">
        <el-input ref="input" v-bind="$attrs" size="small" :placeholder="placeholder"
            :aria-label="placeholder" aria-keyshortcuts="Control+k Meta+k">
            <template #suffix>
                <slot>
                    <button type="button" class="search-icon-trigger" :aria-label="placeholder"
                        @mousedown.prevent @click="$emit('search')">
                        <font-awesome-icon icon="search" class="search-icon" />
                    </button>
                </slot>
            </template>
        </el-input>
        <kbd v-if="!$attrs.modelValue && !expanded">{{ shortcut }}</kbd>
    </div>
</template>

<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue';

defineOptions({ inheritAttrs: false });
defineProps({ placeholder: String, expanded: Boolean });
defineEmits(['search']);

const shortcut = /Mac/.test(navigator.platform) ? '⌘ K' : 'Ctrl K';
const input = ref(null);
function focus() { input.value.focus(); }
function blur() { input.value.blur(); }
defineExpose({ focus, blur });

function focusSearch(event) {
    if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k') return;
    if (event.isComposing || event.altKey || event.shiftKey || document.body.classList.contains('el-popup-parent--hidden')) return;
    event.preventDefault();
    focus();
    input.value.select();
}

onMounted(() => document.addEventListener('keydown', focusSearch));
onBeforeUnmount(() => document.removeEventListener('keydown', focusSearch));
</script>

<style scoped>
:deep(.search-icon-trigger) {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 0;
    border: none;
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: pointer;
    touch-action: manipulation;
    user-select: none;
    -webkit-touch-callout: none;
    outline: none;
    visibility: hidden;
    pointer-events: none;
}

:deep(.search-icon-trigger:focus-visible) {
    outline: 2px solid var(--primary-color-accent);
    outline-offset: 3px;
    border-radius: 3px;
}

.search-card:focus-within :deep(.search-icon-trigger),
.search-card.is-settings-open :deep(.search-icon-trigger) {
    visibility: visible;
    pointer-events: auto;
}

.search-card {
    position: relative;
    display: flex;
    align-items: center;
    min-width: 0;
}
kbd {
    position: absolute;
    right: 14px;
    padding: 2px 5px;
    border: 1px solid var(--el-border-color);
    border-radius: 5px;
    color: var(--el-text-color-secondary);
    font-size: 12px;
    pointer-events: none;
}

.search-card:focus-within kbd { display: none; }
@media (max-width: 768px), (pointer: coarse) {
    kbd { display: none; }
}

.search-card :deep(.el-input) {
    background: transparent !important;
    border: none !important;
    box-shadow: none !important;
}
.search-card :deep(.el-input__wrapper) {
    min-width: 0;
    padding: 0 14px;
    border-radius: 20px;
    background: var(--glass-bg);
    backdrop-filter: blur(20px) saturate(1.4);
    -webkit-backdrop-filter: blur(20px) saturate(1.4);
    border: 1px solid var(--glass-border);
    box-shadow: var(--glass-shadow);
}

.search-card :deep(.el-input__inner) {
    width: 280px;
    height: 40px;
    font-size: 1.2em;
    min-width: 0;
    border: none;
    transition: width 0.25s ease;
    background: none;
}

.search-card :deep(.el-input__inner::placeholder) {
    color: var(--el-text-color-placeholder);
    font-style: italic;
    font-weight: 400;
    font-size: 14px;
    opacity: 0.6;
    letter-spacing: 0.5px;
    transition: all 0.3s ease;
}

.search-card :deep(.el-input__inner:focus::placeholder) {
    opacity: 0.4;
    transform: translateX(5px);
}
@media (max-width: 768px) {
    .search-card :deep(.el-input__wrapper) {
        padding: 0 12px;
    }

    .search-card {
        flex: 1;
    }

    .search-card :deep(.el-input__inner) {
        width: 100%;
        height: 32px;
        font-size: 1em;
    }
}
.search-card:focus-within :deep(.el-input__inner),
.search-card.is-settings-open :deep(.el-input__inner) {
    width: 350px;
}
@media (max-width: 768px) {
    .search-card:focus-within :deep(.el-input__inner),
    .search-card.is-settings-open :deep(.el-input__inner) {
        width: 100%;
    }
}
@media (prefers-reduced-motion: reduce) {
    .search-card :deep(.el-input__inner),
    .search-card :deep(.el-input__inner::placeholder) {
        transition: none;
    }
}
:deep(.search-icon) {
    cursor: pointer;
    color: var(--admin-container-color);
    transition: all 0.3s ease;
    font-size: 1.3em;
    opacity: 0;
    transform: scale(0.8);
    pointer-events: none;
}
.search-card:focus-within :deep(.search-icon),
.search-card.is-settings-open :deep(.search-icon) {
    opacity: 1;
    transform: scale(1);
    pointer-events: auto;
}
:deep(.search-icon-trigger:hover .search-icon) {
    color: var(--primary-color-accent);
    transform: scale(1.2);
}
.search-card :deep(.el-input__suffix) {
    display: flex;
    align-items: center;
    right: 10px;
}
</style>
