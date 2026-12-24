<template>
    <div v-if="visibleCount">
        <slot v-if="count !== undefined" />
        <template v-else>
            <div v-for="n in visibleCount" :key="n" class="card-placeholder" :class="{ compact: !previousCount }" aria-hidden="true">
                <span v-for="line in 3" :key="line" class="settings-skeleton"></span>
            </div>
        </template>
    </div>
</template>

<script setup>
import { computed, inject, onBeforeUnmount } from 'vue';

const props = defineProps({ name: String, count: Number, reserveEmpty: Boolean });
const counts = inject('settingsCardCounts');

// 未读取时沿用上次的布局。首次进入时，渠道组预留空状态的高度，供应商列表默认收起。
const previousCount = counts[props.name];
const placeholderCount = previousCount || (props.reserveEmpty ? 1 : 0);
const visibleCount = computed(() => props.count ?? placeholderCount);

onBeforeUnmount(() => {
    if (props.count !== undefined) counts[props.name] = props.count;
});
</script>

<style scoped>
.card-placeholder {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    box-sizing: border-box;
    padding: 16px;
    min-height: 164px;
    border: 1px solid var(--glass-border);
    border-radius: 10px;
    background: var(--glass-header-bg);
    animation: skeleton-delay 150ms step-end;
}

.channel-cards .card-placeholder { min-height: 188px; }
.channel-cards .compact { min-height: 104px; }

@media (max-width: 768px) {
    .channel-cards .compact { min-height: 124px; }
}

.settings-skeleton { height: 12px; width: 75%; }
.settings-skeleton:first-child { width: 40%; height: 16px; }
.settings-skeleton:last-child { width: 48%; align-self: flex-end; }
</style>
