import { reactive, ref, watch, onMounted, onBeforeUnmount, toValue } from 'vue';
import { OverlayScrollbars } from 'overlayscrollbars';
import { rectIntersects, calcSelectionRect } from './rectIntersects.js';

const EDGE_THRESHOLD = 50;
const SCROLL_STEP = 10;

export function useDragSelect({ modes, mainSelector = '.main-container', viewMode, items }) {
  const isDragging = ref(false);
  const selectionRect = reactive({ left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 });
  let anchor;
  let pointer;
  let scroller;
  let lastScrollTop;
  let previousSelection;
  let frame = null;
  let savedUserSelect;

  function getActiveConfig() {
    return modes[toValue(viewMode)];
  }

  function isBlankArea(event) {
    const target = event.target;
    // 必须在主内容区域（el-main）内
    const mainArea = target.closest(mainSelector);
    if (!mainArea) return false;
    // 排除当前模式的可选元素
    const config = getActiveConfig();
    if (config) {
      const itemEl = target.closest(config.itemSelector);
      if (itemEl) {
        const container = toValue(config.containerRef);
        if (container && container.contains(itemEl)) {
          return false;
        }
      }
    }
    // 排除交互元素（按钮、输入框、链接、下拉菜单、分页等）
    const interactive = target.closest('button, a, input, .el-input, .el-dropdown, .el-checkbox, .el-breadcrumb, .el-pagination, .el-pager, .header-content, .breadcrumb-container');
    if (interactive) {
      return false;
    }
    return true;
  }

  // Measure the current page once per frame. A layout change or a scroll can
  // move the cards even when the pointer stays at the same viewport position.
  function updateSelection() {
    const config = getActiveConfig();
    const container = config && toValue(config.containerRef);
    if (!container) return;

    lastScrollTop = scroller.scrollTop;
    const origin = { x: anchor.x, y: anchor.y - lastScrollTop };
    const rect = calcSelectionRect(origin, pointer);
    Object.assign(selectionRect, rect);
    const elements = container.querySelectorAll(config.itemSelector);
    const records = toValue(items);
    elements.forEach((element, index) => {
      const item = records[index];
      if (!item) return;
      const selected = previousSelection.has(item) || rectIntersects(rect, element.getBoundingClientRect());
      if (Boolean(item.selected) !== selected) item.selected = selected;
    });
  }

  function scheduleUpdate() {
    if (frame === null) frame = requestAnimationFrame(updateFrame);
  }

  function updateFrame() {
    frame = null;
    const top = scroller.scrollTop;
    if (pointer.y >= window.innerHeight - EDGE_THRESHOLD) scroller.scrollTop += SCROLL_STEP;
    else if (pointer.y <= EDGE_THRESHOLD) scroller.scrollTop -= SCROLL_STEP;

    updateSelection();
    if (scroller.scrollTop !== top) scheduleUpdate();
  }

  function onScroll() {
    if (scroller.scrollTop !== lastScrollTop) scheduleUpdate();
  }

  function onMouseDown(event) {
    if (isDragging.value || event.button !== 0 || window.innerWidth <= 768 || !getActiveConfig() || !isBlankArea(event)) return;

    scroller = OverlayScrollbars(document.body)?.elements().scrollOffsetElement || document.scrollingElement || document.documentElement;
    lastScrollTop = scroller.scrollTop;
    anchor = { x: event.clientX, y: event.clientY + lastScrollTop };
    pointer = { x: event.clientX, y: event.clientY };
    Object.assign(selectionRect, calcSelectionRect(pointer, pointer));
    previousSelection = new Set();
    const append = event.shiftKey || event.ctrlKey || event.metaKey;
    for (const item of toValue(items)) {
      if (!item.selected) continue;
      if (append) previousSelection.add(item);
      else item.selected = false;
    }

    isDragging.value = true;
    savedUserSelect = document.body.style.userSelect;
    document.body.style.userSelect = 'none';
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('blur', cancelDrag);
  }

  function onMouseMove(event) {
    pointer = { x: event.clientX, y: event.clientY };
    scheduleUpdate();
  }

  function onMouseUp(event) {
    // A release can arrive before the next frame or at a new position.
    if (frame !== null || pointer.x !== event.clientX || pointer.y !== event.clientY || lastScrollTop !== scroller.scrollTop) {
      pointer = { x: event.clientX, y: event.clientY };
      updateSelection();
    }
    cancelDrag();
  }

  function cancelDrag() {
    if (!isDragging.value) return;
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    isDragging.value = false;
    document.body.style.userSelect = savedUserSelect;
    previousSelection.clear();
    scroller = null;
    document.removeEventListener('mousemove', onMouseMove);
    document.removeEventListener('mouseup', onMouseUp);
    window.removeEventListener('scroll', onScroll, true);
    window.removeEventListener('blur', cancelDrag);
  }

  function onResize() {
    if (window.innerWidth <= 768) cancelDrag();
    else if (isDragging.value) scheduleUpdate();
  }

  watch(() => toValue(viewMode), cancelDrag);
  onMounted(() => {
    document.addEventListener('mousedown', onMouseDown);
    window.addEventListener('resize', onResize);
  });
  onBeforeUnmount(() => {
    cancelDrag();
    document.removeEventListener('mousedown', onMouseDown);
    window.removeEventListener('resize', onResize);
  });

  return { isDragging, selectionRect };
}
