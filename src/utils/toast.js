import { ElMessage } from 'element-plus';
import { h, isVNode, shallowReactive } from 'vue';
import TaskToast from '@/components/TaskToast.vue';

const durations = { success: 2000, info: 3000, warning: 3000, error: 4000 };

export function toast(value, type = value?.type || 'info') {
    const options = typeof value === 'object' && !isVNode(value) ? value : { message: value };
    return ElMessage({ duration: durations[type], grouping: true, ...options, type });
}

for (const type of Object.keys(durations)) {
    toast[type] = value => toast(value, type);
}

// 短任务只显示结果。耗时任务在同一条提示里更新进度和结果。
export function startTask(notify, label, signal) {
    const state = shallowReactive({ label, count: 0, total: null, type: null, report: null });
    let handle;
    let timer = setTimeout(show, 300);
    signal.addEventListener('abort', close, { once: true });

    function close() {
        clearTimeout(timer);
        signal.removeEventListener('abort', close);
        handle?.close();
        handle = null;
    }

    function show() {
        if (signal.aborted) return;
        handle = notify({
            customClass: 'task-toast',
            duration: 0,
            grouping: false,
            message: () => h(TaskToast, { state, onClose: close }),
            onClose() {
                // 按 Esc 隐藏进度后，任务结束时仍需显示结果。
                handle = null;
                if (state.type) close();
            },
        });
    }

    return {
        progress(count, total, nextLabel = label) {
            if (state.type || signal.aborted) return;
            Object.assign(state, { count, total, label: nextLabel });
        },
        finish(type, message, report = null) {
            clearTimeout(timer);
            if (signal.aborted) return;
            Object.assign(state, { type, label: message, report });
            if (!handle && !report) {
                close();
                notify[type](message);
                return;
            }
            if (!handle) show();
            if (!report) timer = setTimeout(close, durations[type]);
        },
        close,
    };
}
