<template>
    <el-form-item :label="$t('sysUpload.hfStorageType')">
        <el-segmented v-model="channel.storageType" block :disabled="!creating"
            :options="storageTypes" @change="$emit('change-type')"/>
    </el-form-item>
    <el-form-item :label="$t(bucket ? 'sysUpload.bucketName' : 'sysUpload.repoName')" prop="repo">
        <el-input v-model.trim="channel.repo" :disabled="channel.fixed"
            :placeholder="$t(bucket ? 'sysUpload.hfBucketPlaceholder' : 'sysUpload.repoNamePlaceholder')"/>
    </el-form-item>
    <el-form-item prop="token">
        <template #label>
            {{ $t('sysUpload.accessToken') }}
            <el-tooltip v-if="bucket" placement="top">
                <template #content>
                    <ul class="tooltip-help-list">
                        <li v-for="point in $t('sysUpload.hfTokenTip').split('\n')" :key="point">{{ point }}</li>
                    </ul>
                </template>
                <font-awesome-icon icon="question-circle" class="inline-help-icon"/>
            </el-tooltip>
        </template>
        <el-input v-model.trim="channel.token" :disabled="channel.fixed" type="password" show-password
            :placeholder="$t('sysUpload.accessTokenPlaceholder')"/>
    </el-form-item>
    <template v-if="bucket">
        <el-form-item :label="$t('sysUpload.accessKeyId')" prop="accessKeyId">
            <el-input v-model.trim="channel.accessKeyId" type="password" show-password :placeholder="$t('sysUpload.accessKeyIdPlaceholder')"/>
        </el-form-item>
        <el-form-item :label="$t('sysUpload.secretAccessKey')" prop="secretAccessKey">
            <el-input v-model.trim="channel.secretAccessKey" type="password" show-password :placeholder="$t('sysUpload.secretAccessKeyPlaceholder')"/>
        </el-form-item>
    </template>
    <el-form-item>
        <template #label>
            {{ $t(newRepo ? 'sysUpload.hfCreatePrivate' : 'sysUpload.hfPrivate') }}
            <el-tooltip :content="$t(newRepo ? 'sysUpload.hfCreateTip' : 'sysUpload.privateRepoTip')" placement="top">
                <font-awesome-icon icon="question-circle" class="inline-help-icon"/>
            </el-tooltip>
        </template>
        <el-switch v-model="channel.isPrivate" :loading="loading" :disabled="failed && !newRepo"/>
    </el-form-item>
</template>

<script setup>
import { computed } from 'vue';

const storageTypes = [
    { value: 'bucket', label: 'Storage Bucket' },
    { value: 'dataset', label: 'Dataset' },
];

const props = defineProps({
    channel: { type: Object, required: true },
    creating: Boolean,
    newRepo: Boolean,
    loading: Boolean,
    failed: Boolean,
});
defineEmits(['change-type']);
const bucket = computed(() => props.channel.storageType === 'bucket');
</script>
