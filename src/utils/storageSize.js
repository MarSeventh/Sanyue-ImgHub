export function formatStorageSize(bytes) {
    if (bytes == null) return '—';
    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    let index = 0;
    while (bytes >= 1024 && index < units.length - 1) {
        bytes /= 1024;
        index++;
    }
    return Number(bytes.toFixed(index ? 2 : 0)) + ' ' + units[index];
}
