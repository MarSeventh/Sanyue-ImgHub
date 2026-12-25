<template>
    <div class="settings-search">
        <AdminSearchInput ref="input" v-model="query" container-role="combobox" autocomplete="off"
            :placeholder="$t('settingsSearch.placeholder')" aria-autocomplete="list"
            aria-controls="settings-results" :aria-expanded="open"
            :aria-activedescendant="open && results[selected] ? 'setting-' + selected : undefined"
            @focus="focused = true" @blur="focused = false" @keydown="onKey" @search="chooseSelected" />
        <div v-if="open" id="settings-results" ref="list" role="listbox" class="settings-search-results"
            :style="{ '--viewport-height': viewportHeight + 'px' }" @mousedown.prevent>
            <div v-if="!results.length" class="empty" role="status">{{ $t('settingsSearch.empty') }}</div>
            <div v-for="(item, index) in results" :id="'setting-' + index" :key="item.id" role="option"
                :aria-selected="selected === index" @mouseenter="selected = index" @click="choose(item)">
                <SettingsTabIcon :tab="item.tab" />
                <div>
                    <template v-for="(part, i) in highlight(item.title)" :key="i">
                        <mark v-if="i === 1">{{ part }}</mark><template v-else>{{ part }}</template>
                    </template>
                    <small>{{ item.breadcrumb }}</small>
                </div>
            </div>
        </div>
    </div>
</template>

<script>
import AdminSearchInput from '@/components/dashboard/AdminSearchInput.vue';
import SettingsTabIcon from '@/components/icons/SettingsTabIcon.vue';
import { buildSearchIndex, searchSettings } from './settingsSearch';

export default {
    components: { SettingsTabIcon, AdminSearchInput },
    emits: ['select'],
    data() {
        return {
            query: '', focused: false, selected: 0,
            viewportHeight: window.innerHeight
        };
    },
    computed: {
        index() { return buildSearchIndex(this.$i18n, this.$store.getters.userConfig?.supportsIndexRebuild); },
        results() { return searchSettings(this.index, this.query); },
        open() { return this.focused && !!this.query.trim(); }
    },
    watch: {
        results() {
            this.selected = 0;
            if (this.$refs.list) this.$refs.list.scrollTop = 0;
        }
    },
    mounted() {
        window.visualViewport?.addEventListener('resize', this.measureViewport);
    },
    beforeUnmount() {
        window.visualViewport?.removeEventListener('resize', this.measureViewport);
    },
    methods: {
        measureViewport() {
            this.viewportHeight = window.visualViewport.height;
        },
        highlight(title) {
            const term = this.query.trim();
            const start = title.toLowerCase().indexOf(term.toLowerCase());
            if (start < 0) return [title];
            const end = start + term.length;
            return [title.slice(0, start), title.slice(start, end), title.slice(end)];
        },
        choose(item) {
            this.query = '';
            this.$refs.input.blur();
            this.$emit('select', item);
        },
        chooseSelected() {
            if (this.results.length) this.choose(this.results[this.selected]);
        },
        onKey(event) {
            if (event.isComposing) return;
            if (event.key === 'Escape') {
                this.query = '';
                this.$refs.input.blur();
                return;
            }
            if (!this.results.length) return;
            if (event.key === 'Enter') {
                event.preventDefault();
                this.chooseSelected();
            } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                event.preventDefault();
                const count = this.results.length;
                this.selected = (this.selected + (event.key === 'ArrowDown' ? 1 : -1) + count) % count;
                this.$refs.list.children[this.selected].scrollIntoView({ block: 'nearest' });
            }
        }
    }
};
</script>

<style scoped>
.settings-search {
    position: relative;
    min-width: 0;
    font-size: 14px;
    color: var(--el-text-color-secondary);
}

.settings-search-results {
    position: absolute;
    right: 0;
    top: calc(100% + 8px);
    width: max(100%, 340px);
    box-sizing: border-box;
    max-height: min(440px, var(--viewport-height) - 128px);
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 4px;
    text-align: left;
}

.settings-search-results [role="option"] {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 12px;
    cursor: pointer;
}
[role="option"] svg { width: 16px; height: 16px; flex: none; }
mark { color: var(--settings-accent); background: none; font-weight: 600; }
small { display: block; color: var(--el-text-color-secondary); margin-top: 4px; font-size: 12px; }
.empty { padding: 16px; text-align: center; }

@media (max-width: 768px) {
    .settings-search, .settings-search-results { width: 100%; }
}
</style>
