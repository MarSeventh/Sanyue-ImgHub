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
                <button :aria-expanded="expanded" @click="toggleReport">{{ state.report.viewLabel }}</button>
                <button class="dismiss" :aria-label="state.report.closeLabel" @click="$emit('close')">
                    <el-icon><Close /></el-icon>
                </button>
            </template>
        </div>
        <section v-if="expanded" class="toast-surface report">
            <template v-if="confirming">
                <p class="warning">{{ $t('dashboard.forceDeleteWarning') }}</p>
                <label v-if="eligible.length > 1" class="choice">
                    <input type="checkbox" :checked="selected.length === eligible.length"
                        :indeterminate="selected.length > 0 && selected.length < eligible.length"
                        @change="selected = $event.target.checked ? eligible : []" />
                    {{ $t('dashboard.selectAllRecords') }}
                </label>
                <div class="details">
                    <label v-for="name in eligible" :key="name" class="choice">
                        <input v-if="eligible.length > 1" v-model="selected" type="checkbox" :value="name" />
                        {{ name }}
                    </label>
                </div>
                <footer>
                    <button class="dismiss" @click="confirming = false">{{ $t('common.cancel') }}</button>
                    <button class="retry confirm" :disabled="!selected.length" @click="forceDelete">
                        {{ $t('dashboard.removeRecords', { count: selected.length }) }}
                    </button>
                </footer>
            </template>
            <div v-else class="details" tabindex="0">
                <p v-for="note in state.report.notes" :key="note">{{ note }}</p>
                <div v-for="item in state.report.items" :key="item.name" class="failure">
                    <span>{{ item.name }}</span>
                    <span>{{ item.reason }}</span>
                </div>
            </div>
            <footer v-if="!confirming">
                <button v-if="eligible.length" class="force" @click="confirmDelete">{{ $t('dashboard.forceDelete') }}</button>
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
const confirming = ref(false);
const selected = ref([]);
const eligible = computed(() => props.state.report?.items.filter(item => item.canForce).map(item => item.name) ?? []);
const determinate = computed(() => props.state.count > 0 && props.state.total > 0);

function toggleReport() {
    confirming.value = false;
    expanded.value = !expanded.value;
}

function confirmDelete() {
    selected.value = eligible.value.length === 1 ? eligible.value : [];
    confirming.value = true;
}

function forceDelete() {
    if (props.state.report.force(selected.value)) emit('close');
    confirming.value = false;
}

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
    max-height: calc(100dvh - 100px);
    overflow-y: auto;
    flex-direction: column;
    align-items: stretch;
    padding: 12px 14px;
}
.details {
    min-height: 44px;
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
    flex-wrap: wrap;
    justify-content: flex-end;
    align-items: center;
    gap: 12px;
}
.force { color: var(--toast-red); margin-right: auto; }
.warning { color: var(--el-text-color-primary); line-height: 1.55; }
.choice {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 7px 0;
    line-height: 1.4;
}
.choice input { flex: none; margin: 0; accent-color: var(--toast-blue); }
.choice + .choice { border-top: 1px solid var(--el-border-color-lighter); }
.retry {
    background: #0969d5;
    color: white;
    padding: 6px 12px;
    border-radius: var(--el-border-radius-base);
    margin: 0;
}
.confirm { background: #c32c36; }
.confirm:disabled { opacity: .45; cursor: default; }
</style>
