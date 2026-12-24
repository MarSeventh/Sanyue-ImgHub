<template>
    <div v-if="error" class="load-error" role="alert">
        <span>{{ error }}</span>
        <el-button plain @click="$emit('retry')">{{ $t('common.retry') }}</el-button>
    </div>
    <div v-else class="settings-skeleton" role="status" :aria-label="$t('common.loading')">
        <div v-for="section in 2" :key="section" class="section" aria-hidden="true">
            <div class="heading"></div>
            <div class="card">
                <div v-for="row in 3" :key="row" class="row"></div>
            </div>
        </div>
    </div>
</template>

<script setup>
defineProps({ error: String });
defineEmits(['retry']);
</script>

<style scoped>
.load-error, .card {
    border: 1px solid var(--glass-border);
    border-radius: 16px;
    background: var(--glass-bg);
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

/* 快速响应时跳过占位动画。 */
.settings-skeleton {
    container-type: inline-size;
    animation: appear 100ms ease-out 150ms backwards;
}

@keyframes appear {
    from { opacity: 0; }
}

.section + .section { margin-top: 32px; }
.heading, .row::before, .row::after {
    content: "";
    display: block;
    background: var(--skeleton-bg-color);
    border-radius: 6px;
}
.heading { width: 100px; height: 20px; margin: 4px 0 36px; }
.row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
}
.row + .row { margin-top: 20px; }
.row::before { width: 76px; height: 14px; }
.row:nth-child(2)::before { width: 112px; }
.row::after { width: clamp(260px, 25cqi, 380px); height: 32px; }

@container (max-width: 1019px) {
    .card { padding: 16px; }
    .row { flex-direction: column; align-items: flex-start; }
    .row::after { width: 100%; }
}

@media (prefers-reduced-motion: no-preference) {
    .section { animation: breathe 1.1s ease-in-out 150ms infinite alternate; }
    @keyframes breathe {
        to { opacity: .55; }
    }
}
</style>
