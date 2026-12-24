<template>
    <AIIcon v-if="tab === 'ai'" />
    <svg v-else width="1em" height="1em" stroke-width="2" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <g v-if="tab === 'status'" fill="currentColor" stroke="none">
            <rect x="2" y="12" width="5" height="10" rx="2" />
            <rect x="9.5" y="7" width="5" height="15" rx="2" />
            <rect x="17" y="2" width="5" height="20" rx="2" />
        </g>
        <g v-else-if="tab === 'upload'">
            <path d="M6 18a4.8 4.8 0 0 1-.4-9.55 6.7 6.7 0 0 1 12.9.9A4.4 4.4 0 0 1 18 18" />
            <path d="M12 21V10m-4 4 4-4 4 4" />
        </g>
        <g v-else-if="tab === 'security'">
            <path d="M12 2 3.5 5v6c0 5.2 3.4 8.8 8.5 11 5.1-2.2 8.5-5.8 8.5-11V5Z" />
            <path d="m8.5 11.8 2.4 2.4 4.8-5" />
        </g>
        <g v-else-if="tab === 'page'">
            <rect x="2" y="3.5" width="20" height="17" rx="4" />
            <path d="M2 9.5h20m-14 0v11" />
        </g>
        <g v-else>
            <path d="M2 7h3m6 0h11M2 17h11m6 0h3" />
            <circle cx="8" cy="7" r="3" />
            <circle cx="16" cy="17" r="3" />
        </g>
    </svg>
</template>

<script setup>
import AIIcon from './AIIcon.vue';

defineProps({ tab: { type: String, required: true } });
</script>
