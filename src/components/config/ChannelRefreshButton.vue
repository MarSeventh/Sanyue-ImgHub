<template>
    <el-tooltip :content="label" placement="top" :show-after="300">
        <el-button class="refresh-btn" size="small" plain :aria-label="label" :aria-busy="loading"
            :disabled="loading || disabled" @click="$emit('refresh')">
            <el-icon :size="17" :class="{ 'is-loading': loading }"><Refresh /></el-icon>
        </el-button>
    </el-tooltip>
</template>

<script setup>
import { Refresh } from '@element-plus/icons-vue';

defineProps({
    label: { type: String, required: true },
    loading: Boolean,
    disabled: Boolean,
});
defineEmits(['refresh']);
</script>

<style scoped>
.refresh-btn.el-button {
    flex: none;
    width: 28px;
    height: 28px;
    margin: 0;
    padding: 0;
    border-radius: var(--el-border-radius-base);
    border-color: var(--el-border-color-lighter);
    background: var(--el-fill-color-light);
    color: var(--el-text-color-regular);
}

.refresh-btn.el-button:is(:hover, :focus-visible):not(:disabled),
.refresh-btn.el-button[aria-busy="true"] {
    color: var(--primary-color-accent);
    background: color-mix(in srgb, var(--primary-color) 9%, transparent);
    border-color: color-mix(in srgb, var(--primary-color-accent) 35%, transparent);
}

@media (pointer: coarse) {
    .refresh-btn.el-button { width: 30px; height: 30px; }
}
</style>
