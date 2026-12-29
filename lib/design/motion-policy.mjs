const query = "(prefers-reduced-motion: reduce)";
const observers = new WeakMap();

export function motionMode(doc, browser = doc.defaultView) {
  const { motionMode: mode, reduceMotion, motionPreview } = doc.documentElement.dataset;
  if (reduceMotion === "true" || mode === "reduced") return "reduced";
  if (!mode && browser?.matchMedia?.(query).matches) return "reduced";
  return mode === "lightweight" || motionPreview === "lightweight" ? "lightweight" : "full";
}

export function observeMotionMode(doc, listener, browser = doc.defaultView) {
  let entry = observers.get(doc);
  if (!entry) {
    const listeners = new Set();
    let current = motionMode(doc, browser);
    const update = () => {
      const mode = motionMode(doc, browser);
      if (current === mode) return;
      current = mode;
      listeners.forEach(notify => notify());
    };
    const observer = typeof MutationObserver === "function" ? new MutationObserver(update) : undefined;
    observer?.observe(doc.documentElement, { attributes: true, attributeFilter: ["data-motion-mode", "data-reduce-motion", "data-motion-preview"] });
    const media = browser?.matchMedia?.(query);
    media?.addEventListener("change", update);
    entry = { listeners, stop() { observer?.disconnect(); media?.removeEventListener("change", update); } };
    observers.set(doc, entry);
  }
  const { listeners, stop } = entry;
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (!listeners.size && observers.get(doc) === entry) {
      stop();
      observers.delete(doc);
    }
  };
}

export function motionScrollBehavior(doc) {
  return motionMode(doc) === "full" ? "smooth" : "instant";
}
