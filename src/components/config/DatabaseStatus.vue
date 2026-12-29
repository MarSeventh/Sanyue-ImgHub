<template>
  <el-popover trigger="click" placement="top-end" width="min(264px, 90vw)" :hide-after="0">
    <template #reference>
      <button type="button" class="database-tag" :class="'is-' + modelValue.status"
        :aria-label="[$t('sysStatus.database.title'), modelValue.type, statusLabel].join(' · ')" @click.stop>
        {{ modelValue.type }}<span v-if="modelValue.status !== 'ready'"> · {{ statusLabel }}</span>
      </button>
    </template>

    <div class="database-details">
      <div class="database-title">{{ $t('sysStatus.database.title') }}</div>
      <dl>
        <dt>{{ $t('sysStatus.database.type') }}</dt>
        <dd>{{ databaseName }}</dd>
        <template v-if="modelValue.version">
          <dt>{{ $t('sysStatus.database.version') }}</dt>
          <dd>{{ modelValue.version }}</dd>
        </template>
        <dt>{{ $t('sysStatus.database.status') }}</dt>
        <dd aria-live="polite">{{ statusLabel }}</dd>
      </dl>
      <template v-if="modelValue.status !== 'ready'">
        <div class="database-task">
          {{ taskLabel }}
        </div>
        <div v-if="modelValue.processed > 0">
          {{ $t('sysStatus.database.processed', { count: modelValue.processed.toLocaleString($i18n.locale) }) }}
        </div>
        <template v-if="canRetry">
          <div>{{ errorLabel }}</div>
          <div v-if="modelValue.retryAt">{{ $t('sysStatus.database.retryAt', { time: retryTime }) }}</div>
          <el-button class="database-retry" type="primary" size="small" plain
            :loading="retrying" @click="refresh(true)">{{ $t('common.retry') }}</el-button>
        </template>
      </template>
    </div>
  </el-popover>
</template>

<script>
import fetchWithAuth from '@/utils/fetchWithAuth'
import { requireOk, showRequestError } from '@/utils/requestError'

const POLL_INTERVAL = 15000

export default {
  name: 'DatabaseStatus',
  props: { modelValue: { type: Object, required: true } },
  emits: ['update:modelValue'],
  data() {
    return { retrying: false }
  },
  computed: {
    databaseName() {
      const { type } = this.modelValue
      return ['KV', 'D1'].includes(type) ? 'Cloudflare ' + type : type
    },
    statusLabel() {
      return this.$t('sysStatus.database.' + this.modelValue.status)
    },
    taskLabel() {
      const { task } = this.modelValue
      const key = ['fileQueries', 'fileStatus', 'uploadIPs'].includes(task) ? task : 'upgrade'
      return this.$t('sysStatus.database.' + key)
    },
    canRetry() {
      return ['retrying', 'failed'].includes(this.modelValue.status)
    },
    retryTime() {
      return new Date(this.modelValue.retryAt).toLocaleString(this.$i18n.locale, {
        month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
      })
    },
    errorLabel() {
      const { error } = this.modelValue
      return this.$t('sysStatus.database.' + (['quota', 'unavailable'].includes(error) ? error : 'migration'))
    }
  },
  watch: {
    modelValue: 'scheduleRefresh'
  },
  mounted() {
    document.addEventListener('visibilitychange', this.scheduleRefresh)
    this.scheduleRefresh()
  },
  beforeUnmount() {
    document.removeEventListener('visibilitychange', this.scheduleRefresh)
    clearTimeout(this.timer)
    this.request?.abort()
  },
  methods: {
    // 只轮询迁移状态。隐藏页面和等待退避期间不请求，避免重复加载统计图表。
    scheduleRefresh() {
      clearTimeout(this.timer)
      const { status, retryAt } = this.modelValue
      if (document.hidden || this.request || !['pending', 'running', 'retrying'].includes(status)) return
      const delay = retryAt ? Math.max(POLL_INTERVAL, retryAt - Date.now()) : POLL_INTERVAL
      this.timer = setTimeout(() => this.refresh(), delay)
    },
    async refresh(retry = false) {
      if (this.retrying) return
      clearTimeout(this.timer)
      this.request?.abort()
      const request = new AbortController()
      this.request = request
      this.retrying = retry
      const previous = this.modelValue
      try {
        const action = retry ? 'database-retry' : 'database-status'
        const response = await fetchWithAuth('/api/manage/list?action=' + action, {
          method: retry ? 'POST' : 'GET', signal: request.signal
        })
        const { database } = await requireOk(response).json()
        if (!database) throw new Error('Missing database status')
        if (!request.signal.aborted && (retry || this.modelValue === previous)) {
          this.$emit('update:modelValue', database)
        }
      } catch (error) {
        if (retry && !request.signal.aborted) {
          showRequestError(this.$message, error, this.$t('sysStatus.database.retryFailed'))
        }
      } finally {
        if (!request.signal.aborted) {
          this.request = null
          this.retrying = false
          this.scheduleRefresh()
        }
      }
    }
  }
}
</script>

<style scoped>
.database-tag {
  position: relative;
  color: var(--el-text-color-regular);
  background: color-mix(in srgb, currentColor 8%, transparent);
  border: 1px solid color-mix(in srgb, currentColor 14%, transparent);
  border-radius: 6px;
  padding: 3px 8px;
  font: inherit;
  font-size: 12px;
  line-height: 16px;
  cursor: pointer;
  transition: background-color 0.2s;
}

/* 预留触摸区域。卡片较窄时状态文字收进浮层，保留颜色指示。 */
.database-tag::after {
  content: '';
  position: absolute;
  inset: -8px -4px;
}

.database-tag.is-ready {
  position: absolute;
  top: 12px;
  right: 12px;
}

@container (max-width: 310px) or (min-width: 445px) {
  .database-tag {
    position: absolute;
    top: 12px;
    right: 12px;
  }
}

@container (max-width: 310px) {
  .database-tag span {
    display: none;
  }

  .database-tag:not(.is-ready)::before {
    content: '';
    display: inline-block;
    width: 6px;
    height: 6px;
    margin-right: 4px;
    vertical-align: 2px;
    background: currentColor;
    border-radius: 50%;
  }
}

.database-tag:hover,
.database-tag:focus-visible,
.database-tag[aria-expanded="true"] {
  background: color-mix(in srgb, currentColor 15%, transparent);
}

.database-tag.is-running,
.database-tag.is-pending {
  color: var(--settings-accent);
}

.database-tag.is-retrying {
  color: color-mix(in srgb, var(--el-color-warning) 75%, var(--el-text-color-primary));
}

.database-tag.is-failed {
  color: color-mix(in srgb, var(--el-color-danger) 78%, var(--el-text-color-primary));
}

.database-details {
  font-size: 13px;
  line-height: 1.6;
  color: var(--el-text-color-regular);
  text-align: start;
  overflow-wrap: anywhere;
}

.database-title,
.database-task {
  color: var(--el-text-color-primary);
  font-weight: 600;
}

.database-title {
  margin-bottom: 8px;
  font-size: 14px;
}

.database-details dl {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 6px 12px;
  margin: 0;
}

.database-details dd {
  text-align: end;
  margin: 0;
  color: var(--el-text-color-primary);
}

.database-task {
  margin-top: 10px;
  border-top: 1px solid var(--el-border-color-lighter);
  padding-top: 10px;
}

.database-retry {
  margin-top: 8px;
}
</style>
