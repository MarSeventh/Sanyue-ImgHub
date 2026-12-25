<template>
    <nav class="settings-tabs" :class="{ collapsed: isCollapse }" :data-entry="bottomBar ? 'up' : 'left'"
        :aria-label="$t('sysConfigTabs.navigation')">
        <div class="tab-list" :class="{ sliding: preview !== null }" :style="{ '--active-tab': preview ?? activeTab }"
            @touchmove.passive="previewTab" @touchend="finishSlide" @touchcancel="preview = null">
            <button v-for="(tab, index) in settingsTabs" :key="tab.id" type="button"
                :class="{ selected: index === (preview ?? activeTab) }"
                :aria-current="activeIndex === tab.id ? 'page' : undefined"
                :aria-label="$t(tab.title)" :title="$t(tab.title)"
                @click="$emit('select', tab.id)">
                <SettingsTabIcon :tab="tab.id" />
                <span ref="labels" class="full-label">{{ $t(tab.title) }}</span>
                <span class="short-label">{{ $t('sysConfigTabs.short.' + tab.id) }}</span>
            </button>
        </div>
        <button type="button" class="toggle" :aria-expanded="!isCollapse" :aria-label="$t('sysConfigTabs.toggle')"
            @click="$emit('update:isCollapse', !isCollapse)">
            <font-awesome-icon :icon="isCollapse ? 'angle-double-right' : 'angle-double-left'" />
        </button>
    </nav>
</template>

<script setup>
import { computed, onMounted, onBeforeUnmount, ref } from 'vue';
import { useMediaQuery } from '@vueuse/core';
import SettingsTabIcon from '@/components/icons/SettingsTabIcon.vue';
import { settingsTabs } from './settingsOptions';

const props = defineProps({ activeIndex: String, isCollapse: Boolean });
const emit = defineEmits(['select', 'update:isCollapse', 'label-width']);
const bottomBar = useMediaQuery('(max-width: 768px), (pointer: coarse) and (max-height: 500px)');
const activeTab = computed(() => settingsTabs.findIndex(tab => tab.id === props.activeIndex));

// 横向滑动只预览选中位置，松手后才触发路由跳转和未保存检查。
const preview = ref(null);
function previewTab(event) {
    const list = event.currentTarget;
    if (event.touches.length !== 1 || !bottomBar.value) return;
    const { clientX, clientY } = event.touches[0];
    const bounds = list.getBoundingClientRect();
    const index = Math.floor((clientX - bounds.left) / bounds.width * settingsTabs.length);
    preview.value = clientY >= bounds.top && clientY <= bounds.bottom && settingsTabs[index] ? index : null;
}

function finishSlide(event) {
    if (preview.value === null) return;
    event.preventDefault();
    const tab = settingsTabs[preview.value];
    preview.value = null;
    emit('select', tab.id);
}

// 观察文字本身的宽度，切换语言、加载字体或折叠时都不必临时展开侧栏。
const labels = ref([]);
const observer = new ResizeObserver(() => {
    const width = Math.max(...labels.value.map(label => label.offsetWidth));
    if (width) emit('label-width', width);
});
onMounted(() => labels.value.forEach(label => observer.observe(label)));
onBeforeUnmount(() => observer.disconnect());
</script>

<style scoped>
.settings-tabs {
    position: fixed;
    z-index: 1000;
    left: 8px;
    top: 50%;
    transform: translateY(-50%);
    width: var(--sidebar-width);
    max-height: calc(var(--page-height) - 150px);
    overflow: hidden auto;
    border-radius: 16px;
    background: var(--glass-bg);
    backdrop-filter: blur(12px) saturate(1.4);
    -webkit-backdrop-filter: blur(12px) saturate(1.4);
    border: 1px solid var(--glass-border);
    transition: width .3s ease;
    --selected-bg: color-mix(in srgb, var(--settings-accent) 15%, transparent);
}

.tab-list { padding: 8px; }

button {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    height: 42px;
    overflow: hidden;
    padding: 0 12px;
    color: inherit;
    background: transparent;
    border: 0;
    border-radius: 10px;
    font: inherit;
    font-size: 14px;
    font-weight: 500;
    cursor: pointer;
    transition: background-color var(--highlight-transition), color var(--highlight-transition);
}

button svg {
    width: 16px;
    height: 16px;
    flex: none;
}

.full-label {
    flex: none;
    white-space: nowrap;
    transition: opacity .2s ease .05s;
}

.collapsed .full-label {
    opacity: 0;
    transition: opacity .1s ease;
}

.toggle {
    justify-content: center;
    border-top: 1px solid color-mix(in srgb, currentColor 8%, transparent);
    border-radius: 0;
}

.short-label { display: none; }

@media (hover: hover) {
    button:hover { background: color-mix(in srgb, currentColor 6%, transparent); }
}

button[aria-current] {
    color: var(--settings-accent);
    background: var(--selected-bg);
}

@media (prefers-reduced-motion: reduce) {
    .settings-tabs, .full-label, .collapsed .full-label { transition: none; }
}

@media (max-width: 768px), (pointer: coarse) and (max-height: 500px) {
    .settings-tabs {
        left: 50%;
        top: auto;
        bottom: var(--tab-inset);
        transform: translateX(-50%);
        box-sizing: border-box;
        width: min(368px, 100% - 32px);
        height: var(--tab-height);
        padding: 3px;
        max-height: none;
        /* 底栏会覆盖正文，沿用侧栏的边框和圆角，增加底色以保证文字清晰。 */
        background: color-mix(in srgb, var(--glass-bg) 48%, var(--el-bg-color));
        backdrop-filter: blur(var(--glass-backdrop-blur)) saturate(1.4);
        -webkit-backdrop-filter: blur(var(--glass-backdrop-blur)) saturate(1.4);
        transition: none;
    }

    .toggle, .full-label { display: none; }
    .short-label { display: block; }

    .tab-list {
        position: relative;
        display: grid;
        height: 100%;
        padding: 0;
        grid-auto-flow: column;
        grid-auto-columns: 1fr;
        touch-action: pan-y;
    }

    .tab-list::before {
        content: "";
        position: absolute;
        inset: 0;
        width: calc(100% / v-bind('settingsTabs.length'));
        transform: translateX(calc(100% * var(--active-tab)));
        background: var(--selected-bg);
        border-radius: 12px;
        pointer-events: none;
    }

    .tab-list button {
        position: relative;
        flex-direction: column;
        justify-content: center;
        min-width: 0;
        height: auto;
        padding: 0;
        gap: 2px;
        color: var(--el-text-color-regular);
        background: transparent;
        font: 500 11px/1.1 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        border-radius: 12px;
        user-select: none;
        transition: none;
    }

    .tab-list button svg { width: 20px; height: 20px; }
    .tab-list button.selected { color: var(--settings-accent); font-weight: 600; }
    .tab-list button:lang(en) { font-size: clamp(10px, 2.8vw, 11px); }
    .tab-list button:focus-visible { outline: 2px solid var(--settings-accent); outline-offset: -2px; }

    @media (prefers-reduced-motion: no-preference) {
        .tab-list::before { transition: transform .25s cubic-bezier(.2, .8, .3, 1); }
        .tab-list.sliding::before { transition-duration: .1s; }
        .tab-list button { transition: color .16s ease; }
        .tab-list button svg { transition: transform .16s ease; }
        .tab-list button:active svg { transform: scale(.91); }
    }
}
</style>
