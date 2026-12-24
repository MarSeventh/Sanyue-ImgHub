<template>
    <div class="model-controls">
        <el-select :model-value="modelValue" filterable :clearable="!followLabel" :value-on-clear="''"
            popper-class="ai-model-options"
            :empty-values="followLabel ? [null, undefined] : undefined" :disabled="busy || !groups.length"
            :placeholder="groups.length ? $t('sysAI.chooseModel') : emptyText"
            :no-match-text="$t('sysAI.noMatches')" @update:model-value="$emit('update:modelValue', $event)">
            <el-option v-if="followLabel" value="" :label="followLabel" :title="followLabel" />
            <el-option-group v-for="group in groups" :key="group.id" :label="group.name">
                <el-option v-for="model in group.models" :key="model.id" :value="model.id"
                    :label="group.name + ' · ' + model.model" :title="group.name + ' · ' + model.model">{{ model.model }}</el-option>
            </el-option-group>
        </el-select>
        <el-tooltip :content="$t('sysAI.test')" placement="top">
            <el-button plain circle :aria-label="$t('sysAI.test')" :disabled="busy || !testable"
                :loading="testing" @click="$emit('test')">
                <template #icon><font-awesome-icon icon="link" /></template>
            </el-button>
        </el-tooltip>
    </div>
</template>

<script setup>
defineProps({
    modelValue: String,
    groups: { type: Array, required: true },
    followLabel: String,
    emptyText: String,
    testable: Boolean,
    testing: Boolean,
    busy: Boolean
});
defineEmits(['update:modelValue', 'test']);
</script>

<style scoped>
.model-controls { display: flex; align-items: center; gap: 8px; width: 100%; }
.model-controls .el-select { flex: 1; min-width: 0; max-width: 400px; }
:global(.ai-model-options .el-select-dropdown) { max-width: min(560px, 100vw - 24px); }
:global(.ai-model-options .el-select-group__title) { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
</style>
