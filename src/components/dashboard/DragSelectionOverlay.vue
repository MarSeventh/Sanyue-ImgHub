<template>
    <div class="drag-select-overlay" aria-hidden="true" :style="{
        left: rect.left + 'px',
        top: rect.top + 'px',
        width: rect.width + 'px',
        height: rect.height + 'px'
    }"></div>
</template>

<script setup>
defineProps({ rect: { type: Object, required: true } });
</script>

<style scoped>
.drag-select-overlay {
    position: fixed;
    background: rgba(24, 144, 255, 0.1);
    border: 1px solid rgba(24, 144, 255, 0.6);
    pointer-events: none;
    z-index: 9999;
    border-radius: 2px;
}
</style>
