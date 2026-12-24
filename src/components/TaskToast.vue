<template>
    <div class="task">
        <div class="toast-surface" :class="'el-message--' + (state.type || 'info')">
            <el-icon v-if="state.type" class="el-message__icon" aria-hidden="true">
                <component :is="icons[state.type]" />
            </el-icon>
            <svg v-else viewBox="0 0 20 20" class="indicator" role="progressbar"
                :aria-label="state.label" :aria-valuenow="determinate ? state.count : undefined"
                :aria-valuemax="determinate ? state.total : undefined">
                <template v-if="determinate">
                    <circle cx="10" cy="10" r="8" opacity=".2" />
                    <circle cx="10" cy="10" r="8" pathLength="100" stroke-dasharray="100"
                        :stroke-dashoffset="100 - state.count / state.total * 100" transform="rotate(-90 10 10)" />
                </template>
                <g v-else class="spinner">
                    <path v-for="n in 8" :key="n" d="M10 1.5v3.2" :transform="`rotate(${n * 45} 10 10)`" :opacity="n / 8" />
                </g>
            </svg>
            <span class="el-message__content">{{ state.label }}</span>
            <span v-if="!state.type && state.count" class="count">
                {{ determinate ? `${state.count} / ${state.total}` : $t('dashboard.filesProcessed', { count: state.count }) }}
            </span>
            <template v-if="state.report">
                <button :aria-expanded="expanded" @click="expanded = !expanded">{{ state.report.viewLabel }}</button>
                <button class="dismiss" :aria-label="state.report.closeLabel" @click="$emit('close')">
                    <el-icon><Close /></el-icon>
                </button>
            </template>
        </div>
        <section v-if="expanded" class="toast-surface report">
            <div class="details" tabindex="0">
                <p v-for="note in state.report.notes" :key="note">{{ note }}</p>
                <div v-for="item in state.report.items" :key="item.name" class="failure">
                    <span>{{ item.name }}</span>
                    <span>{{ item.reason }}</span>
                </div>
            </div>
            <footer>
                <button class="dismiss" @click="$emit('close')">{{ state.report.closeLabel }}</button>
                <button v-if="state.report.retryLabel" class="retry" @click="retry">{{ state.report.retryLabel }}</button>
            </footer>
        </section>
    </div>
</template>

<script setup>
import { ref, computed } from 'vue';
import { CircleCheckFilled, CircleCloseFilled, WarningFilled, InfoFilled, Close } from '@element-plus/icons-vue';

const props = defineProps({ state: { type: Object, required: true } });
const emit = defineEmits(['close']);
const icons = { success: CircleCheckFilled, error: CircleCloseFilled, warning: WarningFilled, info: InfoFilled };
const expanded = ref(false);
const determinate = computed(() => props.state.count > 0 && props.state.total > 0);

function retry() {
    if (props.state.report.retry()) emit('close');
}
</script>

<style scoped>
.task {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    min-width: 0;
}
.indicator {
    flex: none;
    width: 18px;
    height: 18px;
    fill: none;
    stroke: var(--toast-blue);
    stroke-width: 2;
    stroke-linecap: round;
}
.spinner {
    transform-origin: center;
    animation: spin .85s steps(8) infinite;
}
@keyframes spin {
    to { transform: rotate(360deg); }
}
@media (prefers-reduced-motion: reduce) {
    .spinner { animation: none; }
}
.count, .task .report {
    font-size: 13px;
    font-weight: 400;
    color: var(--el-text-color-regular);
    font-variant-numeric: tabular-nums;
}
.count { white-space: nowrap; }
button {
    display: inline-flex;
    align-items: center;
    flex: none;
    padding: 8px 4px;
    margin-block: -8px;
    color: var(--toast-blue);
    font: inherit;
    font-weight: 500;
    background: transparent;
    border: none;
    cursor: pointer;
}
button:hover { opacity: .78; }
:focus-visible { outline: 2px solid var(--toast-blue); }
.dismiss { color: var(--el-text-color-regular); }
.toast-surface > .dismiss {
    justify-content: center;
    min-width: 32px;
    min-height: 34px;
    margin-right: -6px;
}
.task .report {
    width: min(344px, 100vw - 32px);
    flex-direction: column;
    align-items: stretch;
    padding: 12px 14px;
}
.details {
    max-height: min(38vh, 320px);
    overflow-y: auto;
    overscroll-behavior: contain;
    overflow-wrap: anywhere;
}
.details p + p { margin-top: 6px; }
.failure {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    padding: 9px 0;
}
p + .failure { margin-top: 9px; }
.failure:not(:first-child) { border-top: 1px solid var(--el-border-color-lighter); }
.failure span:first-child { color: var(--el-text-color-primary); }
.failure span:last-child { flex: none; max-width: 54%; text-align: right; }
footer {
    display: flex;
    justify-content: flex-end;
    align-items: center;
    gap: 12px;
}
.retry {
    background: #0969d5;
    color: white;
    padding: 6px 12px;
    border-radius: var(--el-border-radius-base);
    margin: 0;
}
</style>
