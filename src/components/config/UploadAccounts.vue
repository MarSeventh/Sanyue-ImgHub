<template>
    <div class="upload-accounts">
        <h4 class="second-title" data-setting="sysSecurity.uploadAccounts">
            {{ $t('sysSecurity.uploadAccounts') }}
            <el-switch :model-value="enabled" :aria-label="$t('sysSecurity.uploadAccounts')"
                :disabled="disabled || (!hasAdminPassword && !enabled)"
                @update:model-value="$emit('update:enabled', $event)" />
        </h4>
        <p v-if="!hasAdminPassword" class="hint">{{ $t('sysSecurity.accountAdminRequired') }}</p>
        <template v-if="enabled || accounts.length">
            <p v-if="!enabled" class="hint">{{ $t(hasAuthCode ? 'sysSecurity.codeOnly' : 'sysSecurity.publicUploads') }}</p>
            <p v-else-if="hasAuthCode" class="hint">{{ $t('sysSecurity.sharedCodeActive') }}</p>
            <p v-else-if="!accounts.some(row => row.enabled)" class="hint warning">{{ $t('sysSecurity.noUploadAccounts') }}</p>
            <p v-else class="hint">{{ $t('sysSecurity.accountsOnly') }}</p>
            <p v-if="enabled" class="hint">{{ $t('sysSecurity.accountHistoryHint') }}</p>
            <div v-for="(row, index) in accounts" :key="row.username" class="account-row">
                <span class="account-name">{{ row.username }}</span>
                <el-switch :model-value="row.enabled" :aria-label="$t('sysSecurity.enableAccount', { name: row.username })"
                    :disabled="disabled || !enabled" @update:model-value="setEnabled(index, $event)" />
                <el-button link type="primary" :disabled="disabled || !hasAdminPassword" @click="openEditor(index)">
                    {{ $t('sysSecurity.resetPassword') }}
                </el-button>
                <el-button link type="danger" :disabled="disabled" @click="removeAccount(index)">
                    {{ $t('common.delete') }}
                </el-button>
            </div>
            <el-button v-if="enabled" class="add-account" type="primary" plain
                :disabled="disabled || !hasAdminPassword || accounts.length >= limit" @click="openEditor()">
                {{ $t('sysSecurity.addAccount') }} ({{ accounts.length }}/{{ limit }})
            </el-button>
        </template>
        <el-dialog v-model="editorOpen" append-to-body width="min(420px, 92%)" destroy-on-close
            :title="$t(editingIndex < 0 ? 'sysSecurity.addAccount' : 'sysSecurity.resetPassword')"
            @closed="draft = {}">
            <el-form label-position="top" :model="draft" :disabled="disabled" @submit.prevent="saveAccount">
                <el-form-item :label="$t('login.username')">
                    <el-input v-model="draft.username" :disabled="editingIndex >= 0" autocomplete="off"
                        :placeholder="$t('sysSecurity.accountNameRule')" />
                </el-form-item>
                <el-form-item :label="$t('login.password')">
                    <el-input v-model="draft.password" type="password" autocomplete="new-password" show-password
                        :placeholder="$t('sysSecurity.accountPasswordRule')" />
                </el-form-item>
                <el-form-item :label="$t('sysSecurity.confirmPassword')">
                    <el-input v-model="draft.confirm" type="password" autocomplete="new-password" show-password
                        @keyup.enter="saveAccount" />
                </el-form-item>
                <div v-if="error" role="alert" class="error">{{ $t(error) }}</div>
                <div class="hint">{{ $t('sysSecurity.saveAccountsHint') }}</div>
            </el-form>
            <template #footer>
                <el-button @click="editorOpen = false">{{ $t('common.cancel') }}</el-button>
                <el-button type="primary" :disabled="disabled" @click="saveAccount">{{ $t('common.confirm') }}</el-button>
            </template>
        </el-dialog>
    </div>
</template>

<script>
export default {
    name: 'UploadAccounts',
    props: {
        accounts: { type: Array, required: true },
        enabled: Boolean,
        disabled: Boolean,
        hasAdminPassword: Boolean,
        hasAuthCode: Boolean
    },
    emits: ['update:accounts', 'update:enabled'],
    data() {
        return { limit: 20, editingIndex: -1, editorOpen: false, draft: {}, error: '' };
    },
    methods: {
        setEnabled(index, enabled) {
            const rows = this.accounts.slice();
            rows[index] = { ...rows[index], enabled };
            this.$emit('update:accounts', rows);
        },
        openEditor(index = -1) {
            this.editingIndex = index;
            this.draft = { username: this.accounts[index]?.username || '', password: '', confirm: '' };
            this.error = '';
            this.editorOpen = true;
        },
        saveAccount() {
            if (this.disabled || !this.editorOpen) return;
            const index = this.editingIndex;
            const username = index < 0 ? this.draft.username.trim() : this.accounts[index].username;
            const { password, confirm } = this.draft;
            if (!/^[A-Za-z0-9_\u4e00-\u9fff-]{2,32}$/.test(username)) {
                this.error = 'sysSecurity.accountNameRule';
            } else if (index < 0 && this.accounts.some(row => row.username.toLowerCase() === username.toLowerCase())) {
                this.error = 'sysSecurity.duplicateAccount';
            } else if (password.length < 8 || password.length > 128) {
                this.error = 'sysSecurity.accountPasswordRule';
            } else if (password !== confirm) {
                this.error = 'sysSecurity.passwordMismatch';
            } else {
                const rows = this.accounts.slice();
                if (index < 0) {
                    if (rows.length >= this.limit) return;
                    rows.push({ username, password, enabled: true });
                } else {
                    rows[index] = { ...rows[index], password };
                }
                this.$emit('update:accounts', rows);
                this.editorOpen = false;
            }
        },
        async removeAccount(index) {
            const name = this.accounts[index].username;
            try {
                await this.$confirm(this.$t('sysSecurity.deleteAccountConfirm', { name }), this.$t('common.warning'), {
                    confirmButtonText: this.$t('common.delete'),
                    cancelButtonText: this.$t('common.cancel'),
                    type: 'warning'
                });
            } catch {
                return;
            }
            if (!this.disabled) this.$emit('update:accounts', this.accounts.filter(row => row.username !== name));
        }
    }
};
</script>

<style scoped>
.second-title {
    justify-content: space-between;
}

.hint {
    margin: 0;
    color: var(--el-text-color-regular);
    font-size: 14px;
    line-height: 1.6;
    text-align: left;
}

.warning { color: var(--el-color-warning); }
.error { color: var(--el-color-danger); }

.account-row {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 12px;
    padding-block: 8px;
    border-bottom: 1px solid var(--el-border-color-lighter);
}

.account-name {
    flex: 1;
    overflow-wrap: anywhere;
    text-align: left;
}

.account-row .el-button + .el-button { margin: 0; }
.add-account { margin-top: 12px; }

@container (max-width: 440px) {
    .account-name { flex-basis: calc(100% - 56px); }
}
</style>
