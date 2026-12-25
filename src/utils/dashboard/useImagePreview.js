import { computed, ref, watch } from 'vue';
import { useElementSize } from '@vueuse/core';

export function useImagePreview(stage, changeImage, multiple) {
    const { width, height } = useElementSize(stage);
    const size = ref(null);
    const angle = ref(0);
    const zoom = ref(1);
    const x = ref(0);
    const y = ref(0);
    const dragging = ref(false);
    const moved = ref(false);
    const animate = ref(false);
    const pointers = new Map();
    let gesture;

    const bounds = computed(() => {
        if (!size.value) return null;
        const { naturalWidth, naturalHeight } = size.value;
        return angle.value % 180
            ? { width: naturalHeight, height: naturalWidth }
            : { width: naturalWidth, height: naturalHeight };
    });
    const fit = computed(() => {
        if (!bounds.value || !width.value || !height.value) return 1;
        return Math.min(1, width.value / bounds.value.width, height.value / bounds.value.height);
    });
    const scale = computed(() => fit.value * zoom.value);
    const imageStyle = computed(() => ({
        transform: `translate(${x.value}px, ${y.value}px) rotate(${angle.value}deg) scale(${scale.value})`,
        transition: animate.value ? undefined : 'none'
    }));

    function resetView() {
        zoom.value = 1;
        x.value = y.value = 0;
        cancelGesture();
    }

    function resetImage() {
        animate.value = false;
        size.value = null;
        angle.value = 0;
        resetView();
    }

    watch([width, height], resetView);

    function rotate(degrees) {
        animate.value = true;
        angle.value += degrees;
        resetView();
    }

    function pan(left, top) {
        const limitX = Math.max(0, (bounds.value.width * scale.value - width.value) / 2);
        const limitY = Math.max(0, (bounds.value.height * scale.value - height.value) / 2);
        x.value = Math.min(limitX, Math.max(-limitX, left));
        y.value = Math.min(limitY, Math.max(-limitY, top));
    }

    // 以指针或双指中点为缩放中心，保持该位置的图片内容不动。
    function zoomAt(value, centerX = 0, centerY = 0) {
        if (!size.value) return;
        animate.value = !dragging.value;
        const previous = zoom.value;
        zoom.value = Math.min(Math.max(8, 1 / fit.value), Math.max(0.2, value));
        const ratio = zoom.value / previous;
        pan(centerX + (x.value - centerX) * ratio, centerY + (y.value - centerY) * ratio);
    }

    function toggleSize() {
        if (zoom.value !== 1) resetView();
        else zoomAt(1 / fit.value);
    }

    function wheel(event) {
        if (!event.deltaY) return;
        zoomAt(zoom.value * (event.deltaY < 0 ? 1.2 : 1 / 1.2),
            event.clientX - width.value / 2, event.clientY - height.value / 2);
        animate.value = false;
    }

    function pinch() {
        const [first, second] = pointers.values();
        return {
            x: (first.clientX + second.clientX - width.value) / 2,
            y: (first.clientY + second.clientY - height.value) / 2,
            distance: Math.hypot(first.clientX - second.clientX, first.clientY - second.clientY)
        };
    }

    function start(event) {
        if (event.button !== 0 || pointers.size >= 2) return;
        moved.value = false;
        event.target.setPointerCapture(event.pointerId);
        pointers.set(event.pointerId, event);
        if (pointers.size === 2) {
            if (gesture.swipe) x.value = 0;
            gesture = { pinch: pinch() };
            dragging.value = true;
            return;
        }
        gesture = {
            startX: event.clientX, startY: event.clientY, x: x.value, y: y.value,
            swipe: multiple && event.pointerType !== 'mouse' && zoom.value <= 1
        };
    }

    function move(event) {
        if (!pointers.has(event.pointerId)) return;
        pointers.set(event.pointerId, event);
        if (gesture.pinch) {
            const previous = gesture.pinch;
            const current = pinch();
            if (size.value && previous.distance && current.distance) {
                zoomAt(zoom.value * current.distance / previous.distance, previous.x, previous.y);
                pan(x.value + current.x - previous.x, y.value + current.y - previous.y);
            }
            gesture.pinch = current;
            return;
        }
        const dx = event.clientX - gesture.startX;
        const dy = event.clientY - gesture.startY;
        if (!dragging.value && Math.hypot(dx, dy) < 8) return;
        dragging.value = true;
        if (gesture.swipe) {
            x.value = dx * 0.4;
        } else if (size.value) {
            pan(gesture.x + dx, gesture.y + dy);
        }
    }

    function end(event) {
        if (!pointers.has(event.pointerId)) return;
        moved.value = dragging.value;
        const { swipe, startX, startY, pinch } = gesture;
        cancelGesture();
        if (pinch && zoom.value < 1) resetView();
        if (!swipe) return;
        const dx = event.clientX - startX;
        const dy = event.clientY - startY;
        if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.35) {
            changeImage(dx < 0 ? 1 : -1);
        }
    }

    function cancelGesture() {
        if (gesture?.swipe) {
            animate.value = true;
            x.value = 0;
        }
        pointers.clear();
        dragging.value = false;
        gesture = null;
    }

    return {
        size, zoom, scale, imageStyle, dragging, moved, resetImage, rotate, zoomAt, toggleSize, wheel,
        start, move, end, cancelGesture
    };
}
