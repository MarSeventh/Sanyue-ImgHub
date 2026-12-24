<template>
    <div v-if="error" class="load-error" role="alert">
        <span>{{ error }}</span>
        <el-button plain @click="$emit('retry')">{{ $t('common.retry') }}</el-button>
    </div>
    <div v-else class="settings-skeleton" role="status" :aria-label="$t('common.loading')">
        <div v-for="row in 3" :key="row" class="row" aria-hidden="true"></div>
    </div>
</template>

<script setup>
defineProps({ error: String });
defineEmits(['retry']);
</script>

<style scoped>
.load-error, .settings-skeleton {
    border: 1px solid var(--glass-border);
    border-radius: 16px;
    background: var(--glass-bg);
    backdrop-filter: blur(20px) saturate(1.4);
    -webkit-backdrop-filter: blur(20px) saturate(1.4);
    box-shadow: var(--glass-shadow);
    padding: 20px 24px;
}

.load-error {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-wrap: wrap;
    gap: 12px;
    font-size: 14px;
    color: var(--el-text-color-regular);
}

/* 延迟显示，避免快速切换时闪烁。只让占位条渐变，保持卡片的背景模糊。 */
.settings-skeleton {
    container-type: inline-size;
    animation: appear 150ms step-end;
}

@keyframes appear {
    from { visibility: hidden; }
}

.row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
}

.row + .row { margin-top: 20px; }
.row::before, .row::after {
    content: "";
    background: color-mix(in srgb, var(--el-text-color-primary) 11%, transparent);
    border-radius: 8px;
}
.row::before { width: 76px; height: 12px; }
.row:nth-child(2)::before { width: 112px; }
.row::after { width: clamp(260px, 25cqi, 380px); height: 32px; }

@container (max-width: 1019px) {
    .row { flex-direction: column; align-items: flex-start; }
    .row::after { width: 100%; }
}

@media (prefers-reduced-motion: no-preference) {
    .row { animation: breathe 1.1s ease-in-out 150ms infinite alternate; }
    @keyframes breathe {
        to { opacity: .55; }
    }
}
</style>
