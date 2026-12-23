<template>
    <div class="model-picker">
        <el-input v-model="query" :placeholder="$t('sysAI.search')" clearable @input="page = 1" />
        <div class="selection">
            <el-checkbox :model-value="allSelected" :indeterminate="partSelected"
                :disabled="!available.length || (!allSelected && selected.length >= remaining)" @change="toggleMatches">
                {{ $t('sysAI.selectMatches') }}
            </el-checkbox>
            <el-button text type="primary" size="small" :disabled="!selected.length" @click="selected = []">
                {{ $t('sysAI.clearSelection') }}
            </el-button>
        </div>
        <el-table :data="rows" class="settings-table" :show-header="false" :empty-text="$t('sysAI.noMatches')">
            <el-table-column>
                <template #default="{ row }">
                    <el-checkbox :model-value="existing.has(row.id) || selected.includes(row.id)"
                        :disabled="existing.has(row.id) || (selected.length >= remaining && !selected.includes(row.id))"
                        @change="toggle(row.id, $event)">
                        {{ row.id }}
                    </el-checkbox>
                </template>
            </el-table-column>
        </el-table>
        <el-pagination v-model:current-page="page" :total="matches.length" :page-size="pageSize"
            layout="prev, pager, next" :pager-count="5" hide-on-single-page size="small" />
    </div>
</template>

<script>
export default {
    props: {
        modelValue: { type: Array, required: true },
        catalog: { type: Array, required: true },
        models: { type: Array, required: true },
        remaining: { type: Number, required: true }
    },
    emits: ['update:modelValue'],
    data() {
        return { query: '', page: 1, pageSize: 8 };
    },
    computed: {
        selected: {
            get() { return this.modelValue; },
            set(ids) { this.$emit('update:modelValue', ids); }
        },
        existing() { return new Set(this.models.map(model => model.model.trim())); },
        matches() {
            const query = this.query.trim().toLowerCase();
            return this.catalog.filter(id => id.toLowerCase().includes(query));
        },
        rows() {
            const offset = (this.page - 1) * this.pageSize;
            return this.matches.slice(offset, offset + this.pageSize).map(id => ({ id }));
        },
        available() { return this.matches.filter(id => !this.existing.has(id)); },
        allSelected() { return this.available.length > 0 && this.available.every(id => this.selected.includes(id)); },
        partSelected() { return !this.allSelected && this.available.some(id => this.selected.includes(id)); }
    },
    methods: {
        toggle(id, checked) {
            if (checked) this.selected = [...this.selected, id];
            else this.selected = this.selected.filter(item => item !== id);
        },
        toggleMatches(checked) {
            if (checked) {
                this.selected = [...new Set([...this.selected, ...this.available])].slice(0, this.remaining);
            } else {
                this.selected = this.selected.filter(id => !this.available.includes(id));
            }
        }
    }
};
</script>

<style scoped src="./settingsTable.css"></style>
<style scoped>
.selection { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
.settings-table .el-checkbox { width: 100%; height: auto; min-height: 28px; }
.settings-table :deep(.el-checkbox__label) { white-space: normal; overflow-wrap: anywhere; }
.el-pagination { justify-content: center; margin-top: 12px; }
</style>
