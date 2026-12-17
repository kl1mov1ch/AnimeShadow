// React 19 cleans up the ref with the portal, including nested dialogs.
export function fitModal(close: HTMLButtonElement | null) {
  const panel = close?.parentElement;
  if (!panel || !close) return;
  const viewport = window.visualViewport;
  const resize = () => {
    if (!viewport) return;
    panel.style.setProperty("--visible-height", viewport.height + "px");
    panel.style.setProperty("--visible-top", viewport.offsetTop + "px");
  };
  const pin = () => {
    close.style.translate = `0 ${panel.scrollTop}px`;
  };
  resize();
  pin();
  panel.addEventListener("scroll", pin, { passive: true });
  viewport?.addEventListener("resize", resize);
  viewport?.addEventListener("scroll", resize);
  return () => {
    panel.removeEventListener("scroll", pin);
    viewport?.removeEventListener("resize", resize);
    viewport?.removeEventListener("scroll", resize);
  };
}
