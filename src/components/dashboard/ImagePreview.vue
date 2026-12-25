<template>
    <el-dialog v-model="visible" fullscreen append-to-body :show-close="false"
        class="image-viewer" modal-class="image-viewer-mask" transition="image-preview"
        :title="$t('dashboard.preview')" @close="beginClose" @closed="emit('close')" @keydown="handleKey">
        <div ref="stage" class="stage" :class="{ dragging, enlarged: zoom > 1, 'hide-controls': !showControls }"
            @pointerdown="start" @pointermove="move" @pointerup="end" @pointercancel="cancelGesture"
            @wheel.prevent="wheel" @click.self="closeBackdrop">
            <img v-if="!failed" :key="current.src" :src="current.src" :alt="current.alt"
                :style="imageStyle" :class="{ ready: size }" draggable="false"
                @load="loaded" @error="loadFailed" @click="toggleControls" @dblclick="toggleZoom" />
            <span v-if="failed" role="alert">{{ $t('dashboard.loadFailed') }}</span>
            <el-icon v-else-if="!size" class="is-loading" :size="24"><Loading /></el-icon>
        </div>

        <button class="glass close" :aria-label="$t('common.close')" :title="$t('common.close')" @click="visible = false">
            <Close />
        </button>
        <div v-if="images.length > 1" class="paging">
            <button class="previous" :aria-label="$t('imagePreview.previous')" @click="changeImage(-1)"><ArrowLeft /></button>
            <span aria-live="polite" class="count">{{ index + 1 }} / {{ images.length }}</span>
            <button class="next" :aria-label="$t('imagePreview.next')" @click="changeImage(1)"><ArrowRight /></button>
        </div>

        <div v-if="size" class="glass tools">
            <button :title="$t('imagePreview.zoomOut')" :aria-label="$t('imagePreview.zoomOut')" @click="zoomAt(zoom / 1.2)"><Minus /></button>
            <button class="scale" :title="$t(sizeLabel)" :aria-label="$t(sizeLabel)" @click="toggleSize">
                {{ Math.round(scale * 100) }}%
            </button>
            <button :title="$t('imagePreview.zoomIn')" :aria-label="$t('imagePreview.zoomIn')" @click="zoomAt(zoom * 1.2)"><Plus /></button>
            <span class="divider"></span>
            <button :title="$t('imagePreview.left')" :aria-label="$t('imagePreview.left')" @click="rotate(-90)"><RefreshLeft /></button>
            <button :title="$t('imagePreview.right')" :aria-label="$t('imagePreview.right')" @click="rotate(90)"><RefreshRight /></button>
        </div>
    </el-dialog>
</template>

<script setup>
import { computed, ref, onMounted, onBeforeUnmount } from 'vue';
import { OverlayScrollbars } from 'overlayscrollbars';
import { ArrowLeft, ArrowRight, Close, Loading, Minus, Plus, RefreshLeft, RefreshRight } from '@element-plus/icons-vue';
import { useImagePreview } from '@/utils/dashboard/useImagePreview';

const props = defineProps({ images: Array, initialIndex: Number });
const emit = defineEmits(['close']);
const visible = ref(true);
const stage = ref(null);
const index = ref(props.initialIndex);
const failed = ref(false);
const current = computed(() => props.images[index.value]);
const {
    size, zoom, scale, imageStyle, dragging, resetImage, rotate, zoomAt, toggleSize, wheel,
    start, move, end, cancelGesture, moved
} = useImagePreview(stage, changeImage, props.images.length > 1);
const sizeLabel = computed(() => zoom.value === 1 ? 'imagePreview.original' : 'imagePreview.fit');
const showControls = ref(true);
let tapTimer;
let closing = false;

function beginClose() {
    closing = true;
    clearTimeout(tapTimer);
}

function loaded({ target }) {
    if (closing) return;
    size.value = { naturalWidth: target.naturalWidth, naturalHeight: target.naturalHeight };
}

function loadFailed() {
    if (closing) return;
    failed.value = true;
    showControls.value = true;
}

function changeImage(step) {
    const count = props.images.length;
    if (count < 2) return;
    clearTimeout(tapTimer);
    resetImage();
    failed.value = false;
    index.value = (index.value + step + count) % count;
}

function closeBackdrop() {
    if (!moved.value) visible.value = false;
}

// 等待双击手势结束，避免缩放时工具栏闪烁。
function toggleControls() {
    if (moved.value) return;
    clearTimeout(tapTimer);
    tapTimer = setTimeout(() => { showControls.value = !showControls.value; }, 260);
}

function toggleZoom(event) {
    clearTimeout(tapTimer);
    if (moved.value) return;
    if (zoom.value !== 1) return toggleSize();
    zoomAt(2, event.clientX - stage.value.clientWidth / 2, event.clientY - stage.value.clientHeight / 2);
}

function handleKey(event) {
    if (closing || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === 'Tab') showControls.value = true;
    switch (event.key) {
        case 'ArrowLeft': changeImage(-1); break;
        case 'ArrowRight': changeImage(1); break;
        case 'ArrowUp': zoomAt(zoom.value * 1.2); break;
        case 'ArrowDown': zoomAt(zoom.value / 1.2); break;
        case ' ':
            if (event.target.closest('button')) return;
            toggleSize();
            break;
        default: return;
    }
    event.preventDefault();
}

// 页面滚动由 OverlayScrollbars 接管，关闭预览后恢复打开前的设置。
let scrollbars;
let overflow;
onMounted(() => {
    scrollbars = OverlayScrollbars(document.body);
    if (scrollbars) {
        overflow = scrollbars.options().overflow;
        scrollbars.options({ overflow: { y: 'hidden' } });
    }
});
onBeforeUnmount(() => {
    clearTimeout(tapTimer);
    scrollbars?.options({ overflow });
});
</script>

<style>
/* 整个预览一起淡入淡出，避免遮罩先消失时图片仍停在页面上。 */
.el-modal-dialog.image-viewer-mask {
    --el-overlay-color-lighter: rgba(13, 16, 22, .92);
}
.image-preview-enter-active {
    transition: opacity .2s ease-out;
}
.image-preview-leave-active {
    transition: opacity .16s ease-in-out;
}
.image-preview-leave-active .image-viewer {
    pointer-events: none;
}
.image-preview-enter-from,
.image-preview-leave-to {
    opacity: 0;
}
@media (prefers-reduced-motion: no-preference) {
    /* 动画只作用于舞台，图片的缩放、旋转和拖动仍由手势控制。 */
    .image-preview-enter-active .stage {
        transition: transform .2s cubic-bezier(.2, .75, .3, 1);
    }
    .image-preview-leave-active .stage {
        transition: transform .16s ease-in;
    }
    .image-preview-enter-from .stage,
    .image-preview-leave-to .stage {
        transform: scale(.98);
    }
}
@media (prefers-reduced-motion: reduce) {
    .image-preview-enter-active, .image-preview-leave-active { transition-duration: .1s; }
}
.el-dialog.image-viewer {
    padding: 0;
    border: none;
    border-radius: 0 !important;
    background: transparent !important;
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
}
.image-viewer > .el-dialog__header { display: none; }
.image-viewer > .el-dialog__body {
    height: 100%;
    overflow: hidden;
    padding: 0 !important;
    mask-image: none;
    -webkit-mask-image: none;
    color: white;
}
</style>

<style scoped>
.stage {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    touch-action: none;
    user-select: none;
    overflow: hidden;
}
.stage img {
    flex: none;
    visibility: hidden;
    cursor: pointer;
    -webkit-touch-callout: default;
}
.stage img.ready { visibility: visible; }
.stage.enlarged img { cursor: grab; }
.stage.dragging img { cursor: grabbing; }
button {
    display: grid;
    place-items: center;
    width: 38px;
    height: 38px;
    padding: 0;
    border: none;
    border-radius: 10px;
    background: transparent;
    color: inherit;
    cursor: pointer;
    transition: background var(--highlight-transition);
}
.glass, .paging, .paging > * {
    background: rgba(35, 38, 46, .72);
    border: 1px solid rgba(255, 255, 255, .16);
    backdrop-filter: blur(8px);
    -webkit-backdrop-filter: blur(8px);
}
button:focus-visible { outline: 2px solid white; }
button svg { width: 19px; height: 19px; }
@media (hover: hover) {
    button:hover { background: rgba(255, 255, 255, .14); }
    button.glass:hover, .paging button:hover { background: rgba(71, 75, 86, .9); }
}
button:active { background: rgba(255, 255, 255, .2); }
.close, .paging button { position: absolute; }
.hide-controls ~ * {
    visibility: hidden;
    opacity: 0;
}
.close {
    top: calc(16px + env(safe-area-inset-top));
    right: calc(16px + env(safe-area-inset-right));
}
.paging {
    display: contents;
}
.paging button {
    top: 50%;
    transform: translateY(-50%);
}
.previous { left: calc(16px + env(safe-area-inset-left)); }
.next { right: calc(16px + env(safe-area-inset-right)); }
.count, .tools {
    position: absolute;
    font-size: 13px;
    font-variant-numeric: tabular-nums;
}
.count {
    top: calc(16px + env(safe-area-inset-top));
    left: calc(16px + env(safe-area-inset-left));
    line-height: 36px;
    border-radius: 10px;
    padding: 0 13px;
}
.tools {
    left: 50%;
    transform: translateX(-50%);
    bottom: calc(18px + env(safe-area-inset-bottom));
    display: flex;
    align-items: center;
    padding: 4px;
    border-radius: 16px;
}
.scale {
    width: 58px;
    font: inherit;
}
.divider {
    width: 1px;
    height: 18px;
    margin: 0 5px;
    background: rgba(255, 255, 255, .2);
}
@media (max-width: 768px), (pointer: coarse) {
    button { width: 44px; height: 44px; }
    .paging {
        position: absolute;
        inset: calc(16px + env(safe-area-inset-top)) auto auto calc(16px + env(safe-area-inset-left));
        display: flex;
        align-items: center;
        border-radius: 12px;
    }
    .paging button, .paging .count {
        background: transparent;
        border: none;
        backdrop-filter: none;
        -webkit-backdrop-filter: none;
        position: static;
        transform: none;
    }
    .count {
        padding: 0 3px;
    }
    .tools { bottom: calc(12px + env(safe-area-inset-bottom)); }
}
@media (prefers-reduced-motion: no-preference) {
    .stage img.ready, .tools { animation: preview-ready .14s ease-out; }
    .image-preview-leave-active .stage img.ready,
    .image-preview-leave-active .tools { animation-play-state: paused; }
    @keyframes preview-ready { from { opacity: 0; } }
    .stage ~ * { transition: opacity .16s ease, visibility .16s, background var(--highlight-transition); }
    .stage:not(.dragging) img.ready { transition: transform .16s ease-out; }
}
</style>
