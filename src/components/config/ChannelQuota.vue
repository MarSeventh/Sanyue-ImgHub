<template>
    <div class="channel-quota" :class="[status, { compact }]">
        <div class="quota-values">
            <span>
                {{ formatStorageSize(usedMb * 1024 * 1024) }}
                <span v-if="compact" class="quota-limit"> / {{ limit }} GB</span>
            </span>
            <span class="quota-percent">{{ percentText }}</span>
        </div>
        <el-progress :percentage="Math.min(100, percentage)" :stroke-width="5" :show-text="false"
            :aria-label="$t('sysUpload.currentUsage')" :aria-valuetext="percentText" />
        <span v-if="!compact && status" class="quota-notice">
            {{ $t(status === 'paused' ? 'sysUpload.quotaPaused' : 'sysUpload.quotaHigh') }}
        </span>
    </div>
</template>

<script setup>
import { computed } from 'vue';
import { formatStorageSize } from '@/utils/storageSize';

const props = defineProps({
    usedMb: { type: Number, required: true },
    quota: { type: Object, required: true },
    compact: Boolean,
});

const limit = computed(() => props.quota.limitGB || 10);
const threshold = computed(() => props.quota.threshold || 95);
const percentage = computed(() => props.usedMb / 1024 / limit.value * 100);
const percentText = computed(() => {
    if (percentage.value > 0 && percentage.value < 0.1) return '<0.1%';
    const rounded = Math.round(percentage.value * 10) / 10;
    // 例如 94.99% 仍可上传，显示为 <95%。
    if (rounded === threshold.value && percentage.value < threshold.value) return '<' + rounded + '%';
    return rounded + '%';
});
const status = computed(() => {
    if (percentage.value >= threshold.value) return 'paused';
    return percentage.value >= 80 ? 'warning' : '';
});
</script>

<style scoped>
.channel-quota {
    --usage-color: var(--primary-color-accent);
    display: grid;
    gap: 6px;
    min-width: 0;
    flex: 1;
    padding-block: 3px;
    color: var(--el-text-color-primary);
    font-size: 13px;
    line-height: 1.4;
    font-variant-numeric: tabular-nums;
}

.compact {
    margin-top: 12px;
    padding-block: 0;
    font-size: 12px;
}

.quota-values {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    flex-wrap: wrap;
    gap: 2px 6px;
    font-weight: 500;
}

.quota-limit,
.quota-percent {
    color: var(--el-text-color-secondary);
    font-weight: 400;
}

.channel-quota :deep(.el-progress-bar__outer) {
    background: var(--el-border-color-lighter);
}

.channel-quota :deep(.el-progress-bar__inner) {
    background: var(--usage-color);
    transition: width 0.2s ease;
}

.warning { --usage-color: var(--el-color-warning); }
.paused { --usage-color: var(--el-color-danger); }
.quota-notice {
    color: color-mix(in srgb, var(--usage-color) 65%, var(--el-text-color-primary));
    font-size: 12px;
}
</style>
