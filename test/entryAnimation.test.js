import { afterEach, describe, expect, it, vi } from 'vitest';
import entrySource from '@/entry/entry-loader.js?raw';

afterEach(() => {
    vi.useRealTimers();
    document.body.replaceChildren();
    document.documentElement.classList.remove('entry-loading');
    delete window.__siteEntry;
});

describe('page entry', () => {
    it.each([false, true])('unlocks the page once and respects reduced motion (%s)', async reducedMotion => {
        vi.useFakeTimers();
        vi.stubGlobal('matchMedia', () => ({ matches: reducedMotion }));
        vi.stubGlobal('requestAnimationFrame', callback => setTimeout(callback, 16));
        document.body.innerHTML = '<div id="entry-loader"><span class="entry-loader-name"></span></div>'
            + '<div id="app" inert><div data-entry="up"></div></div>';
        const app = document.getElementById('app');
        const card = app.firstElementChild;
        card.getBoundingClientRect = () => new DOMRect(0, 10, 300, 100);
        const animation = { finished: new Promise(() => {}), cancel: vi.fn() };
        card.animate = vi.fn(() => animation);
        const timeline = Object.getOwnPropertyDescriptor(document, 'timeline');
        Object.defineProperty(document, 'timeline', { configurable: true, value: { currentTime: 0 } });
        let onHide;
        const listen = window.addEventListener.bind(window);
        vi.spyOn(window, 'addEventListener').mockImplementation((type, handler, options) => {
            if (type === 'pagehide') onHide = handler;
            else listen(type, handler, options);
        });
        try {
            new Function(entrySource)();
            const ready = window.__siteEntry.finish();
            expect(window.__siteEntry.finish()).toBe(ready);
            await vi.runAllTimersAsync();
            await ready;
            expect(app.hasAttribute('inert')).toBe(false);
            expect(document.getElementById('entry-loader')).toBeNull();
            expect(document.documentElement.classList.contains('entry-loading')).toBe(false);
            expect(card.animate).toHaveBeenCalledTimes(reducedMotion ? 0 : 1);
            onHide();
            expect(animation.cancel).toHaveBeenCalledTimes(reducedMotion ? 0 : 1);
        } finally {
            if (timeline) Object.defineProperty(document, 'timeline', timeline);
            else delete document.timeline;
        }
    });
});
