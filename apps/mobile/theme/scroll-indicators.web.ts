// Only paint the browser's own thumb; keep native scrolling, dragging and keyboard input.
export function installScrollIndicators() {
  const style = document.createElement('style');
  style.textContent = `
    @media (forced-colors: none) {
      @supports selector(::-webkit-scrollbar) {
        ::-webkit-scrollbar { width: 4px; height: 4px; background: transparent; }
        ::-webkit-scrollbar-track, ::-webkit-scrollbar-thumb { background: transparent; }
        [data-scroll-active]::-webkit-scrollbar-thumb { background: rgba(0,0,0,.35); border-radius: 99px; }
        ::-webkit-scrollbar-button, ::-webkit-scrollbar-corner { display: none; }
      }
      @supports not selector(::-webkit-scrollbar) {
        :where(*) { scrollbar-width: thin; scrollbar-color: transparent transparent; }
        [data-scroll-active] { scrollbar-color: rgba(0,0,0,.35) transparent; }
      }
    }`;
  document.head.appendChild(style);
  const timers = new Map<Element, number>();
  function onScroll(event: Event) {
    const element = event.target === document ? document.scrollingElement : event.target;
    if (!(element instanceof Element)) return;
    if (!timers.has(element)) element.setAttribute('data-scroll-active', '');
    window.clearTimeout(timers.get(element));
    timers.set(element, window.setTimeout(() => {
      element.removeAttribute('data-scroll-active');
      timers.delete(element);
    }, 450));
  }
  document.addEventListener('scroll', onScroll, { capture: true, passive: true });
  return () => {
    document.removeEventListener('scroll', onScroll, true);
    timers.forEach((timer, element) => {
      window.clearTimeout(timer);
      element.removeAttribute('data-scroll-active');
    });
    style.remove();
  };
}
