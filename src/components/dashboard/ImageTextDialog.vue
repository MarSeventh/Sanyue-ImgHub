<template>
    <el-dialog v-model="visible" :title="title" width="min(600px, 94vw)" append-to-body
        :close-on-click-modal="!saving" :close-on-press-escape="!saving" :show-close="!saving"
        @close="controller.abort()" @closed="$emit('close')">
        <el-alert v-if="error" type="error" show-icon :closable="false" :title="error" />
        <div v-else-if="loading" class="recognition-status" role="status">
            <el-icon class="is-loading"><Loading /></el-icon>
            {{ $t(ocr ? 'fileDetail.ocrLoading' : 'fileDetail.descriptionLoading') }}
        </div>
        <el-input v-else-if="!ocr" v-model="text" type="textarea" :disabled="saving" :autosize="{ minRows: 3, maxRows: 6 }"
            :aria-label="title" :maxlength="descriptionLimit" show-word-limit />
        <el-input v-else-if="text" type="textarea" :model-value="text" readonly :autosize="{ minRows: 4, maxRows: 14 }"
            :aria-label="title" />
        <div v-else class="recognition-status" role="status">{{ $t('fileDetail.emptyOCR') }}</div>
        <template #footer>
            <el-button :disabled="saving" @click="visible = false">{{ $t(loading || !ocr ? 'common.cancel' : 'common.close') }}</el-button>
            <el-button v-if="error" type="primary" @click="extract">{{ $t('common.retry') }}</el-button>
            <el-button v-else-if="!loading && !ocr" type="primary" :disabled="!text.trim()" :loading="saving"
                @click="$emit('save', { Description: text.trim(), sourceIdentity })">{{ $t('common.save') }}</el-button>
            <el-button v-else-if="text" type="primary" @click="copy">{{ $t('common.copy') }}</el-button>
        </template>
    </el-dialog>
</template>

<script setup>
import { onBeforeUnmount, ref } from 'vue';
import { Loading } from '@element-plus/icons-vue';
import i18n from '@/locales';
import { aiErrorText, recognizeImage } from '@/utils/ai';
import { copyText } from '@/utils/copyText';
import { toast } from '@/utils/toast';

const props = defineProps({
    file: { type: Object, required: true },
    feature: { type: String, required: true },
    descriptionLimit: { type: Number, required: true },
    saving: Boolean
});
defineEmits(['close', 'save']);
const { t, te } = i18n.global;
const ocr = props.feature === 'ocr';
const title = t(ocr ? 'fileDetail.ocr' : 'fileDetail.generateDescription');
const sourceIdentity = ref('');
const visible = ref(true);
const loading = ref(false);
const text = ref('');
const error = ref('');
let controller;

async function extract() {
    controller = new AbortController();
    loading.value = true;
    error.value = '';
    try {
        const result = await recognizeImage(props.file, props.feature, controller.signal);
        text.value = ocr ? result.text : result.description;
        sourceIdentity.value = result.sourceIdentity;
    } catch (cause) {
        if (!controller.signal.aborted) error.value = aiErrorText(cause, t, te);
    } finally {
        loading.value = false;
    }
}

async function copy() {
    try {
        await copyText(text.value);
        toast.success(t('dashboard.copySuccess'));
    } catch {
        toast.error(t('dashboard.copyFailed'));
    }
}

extract();
onBeforeUnmount(() => controller.abort());
</script>

<style scoped>
.recognition-status {
    display: flex;
    justify-content: center;
    align-items: center;
    gap: 8px;
    min-height: 100px;
    color: var(--el-text-color-secondary);
}
</style>
