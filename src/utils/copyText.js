export async function copyText(text) {
    if (navigator.clipboard?.writeText) {
        try {
            await navigator.clipboard.writeText(text);
            return;
        } catch {
            // 部分浏览器限制异步剪贴板访问，尝试复制选中的文本。
        }
    }
    const textarea = document.createElement('textarea');
    textarea.style.cssText = 'position:fixed;clip:rect(0 0 0 0);top:10px';
    textarea.value = text;
    document.body.appendChild(textarea);
    try {
        textarea.select();
        if (!document.execCommand?.('copy')) throw new Error('Copy failed');
    } finally {
        textarea.remove();
    }
}
