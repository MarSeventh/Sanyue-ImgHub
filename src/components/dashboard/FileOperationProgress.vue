<template>
    <div class="file-progress">
        <div class="progress-label">
            <span>{{ label }}</span>
            <span v-if="count" class="progress-count">
                {{ total ? `${count} / ${total}` : $t('dashboard.filesProcessed', { count }) }}
            </span>
        </div>
        <el-progress :aria-label="label" :aria-valuenow="count && total ? count / total * 100 : undefined"
            :show-text="false" :stroke-width="5"
            :indeterminate="!count || !total" :duration="1.5"
            :percentage="count && total ? count / total * 100 : 35" />
        <div v-if="waiting" class="progress-waiting">{{ $t('dashboard.waitingForBatch') }}</div>
    </div>
</template>

<script setup>
import { ref, watch } from 'vue';

const props = defineProps({
    label: String,
    count: Number,
    total: Number,
});

const waiting = ref(false);
watch(() => props.count, (_, __, onCleanup) => {
    waiting.value = false;
    const timer = setTimeout(() => { waiting.value = true; }, 10_000);
    onCleanup(() => clearTimeout(timer));
}, { immediate: true });
</script>

<style scoped>
.file-progress {
    width: min(260px, 100vw - 108px);
    color: var(--el-text-color-primary);
    font-size: 14px;
}
.progress-label {
    display: flex;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 4px 12px;
    margin-bottom: 8px;
}
.progress-count, .progress-waiting {
    color: var(--el-text-color-regular);
    font-variant-numeric: tabular-nums;
}
.progress-waiting {
    margin-top: 8px;
    font-size: 13px;
}
</style>
