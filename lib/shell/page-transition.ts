import { parseMotionEase, parseMotionTime } from "../design/motion-duration.mjs";

const workspace = "[data-page-transition-content]";
const maxSnapshotWaitMs = 120;
const rememberedPages = 24;

type Capture = { commit: (key: string) => boolean; interrupt: () => void };
type PageSession = { current?: string; visited: Set<string>; capture?: Capture };
const sessions = new WeakMap<Document, PageSession>();

function session(doc: Document) {
  const existing = sessions.get(doc);
  if (existing) return existing;
  const created: PageSession = { visited: new Set() };
  sessions.set(doc, created);
  return created;
}

// Search/filter text and fragment changes do not change page identity.
export function pageTransitionKey(pathname: string, search: Pick<URLSearchParams, "get">) {
  return JSON.stringify([pathname, search.get("tab") ?? (pathname === "/my-study-files" ? "my" : ""), search.get("fmView") ?? "all", search.get("view") ?? "", search.get("section") ?? ""]);
}

export function prefersImmediatePage(doc: Document, win: Window) {
  return doc.visibilityState !== "visible" || Boolean(doc.fullscreenElement)
    || doc.documentElement.dataset.reduceMotion === "true"
    || win.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function recordPageCommit(doc: Document, key: string) {
  const current = session(doc);
  if (key === current.current) return false;
  current.current = key;
  current.visited.delete(key);
  current.visited.add(key);
  if (current.visited.size > rememberedPages) {
    const oldest = current.visited.values().next().value;
    if (oldest) current.visited.delete(oldest);
  }
  return current.capture?.commit(key) ?? false;
}

export function interruptPageCapture(doc: Document) {
  sessions.get(doc)?.capture?.interrupt();
}

function captureSurface(doc: Document, win: Window) {
  if (prefersImmediatePage(doc, win) || doc.querySelector('[aria-modal="true"], [data-fullscreen-workspace][data-expanded="true"]')) return false;
  const content = doc.querySelector<HTMLElement>(workspace);
  if (!content || content.querySelector('[data-slot="loading-state"][aria-busy="true"]')) return false;
  const { width, height } = content.getBoundingClientRect();
  return width > 0 && height > 0 && height <= win.innerHeight * 2;
}

/** Wrap a proven revisit while leaving navigation and history with Next. */
export function beginPageCapture(doc: Document, win: Window, target: string, navigate: () => void) {
  const current = session(doc);
  current.capture?.interrupt();
  if (typeof doc.startViewTransition !== "function" || !current.visited.has(target) || current.current === target
    || !captureSurface(doc, win)) return false;

  let transition: ViewTransition | undefined;
  let started = false;
  let release!: () => void;
  const committed = new Promise<void>(resolve => { release = resolve; });
  const media = win.matchMedia("(prefers-reduced-motion: reduce)");
  const dispatch = () => {
    if (started) return;
    started = true;
    navigate();
  };
  const cancel = (allowNavigation: boolean) => {
    if (current.capture !== capture) return;
    cleanup();
    transition?.skipTransition();
    if (allowNavigation) dispatch();
  };
  const onBack = () => cancel(false);
  const onPreference = () => { if (prefersImmediatePage(doc, win)) cancel(true); };
  const observer = typeof MutationObserver === "function" ? new MutationObserver(onPreference) : undefined;
  const deadline = win.setTimeout(() => cancel(true), maxSnapshotWaitMs);
  const cleanup = () => {
    if (current.capture !== capture) return;
    current.capture = undefined;
    release();
    win.clearTimeout(deadline);
    win.removeEventListener("popstate", onBack);
    doc.removeEventListener("visibilitychange", onPreference);
    media.removeEventListener("change", onPreference);
    observer?.disconnect();
    delete doc.documentElement.dataset.nativePageTransition;
  };
  const capture: Capture = {
    interrupt: onBack,
    commit(next) {
      if (!started || next !== target || !captureSurface(doc, win)) {
        cancel(false);
        return false;
      }
      win.clearTimeout(deadline);
      release();
      return true;
    },
  };

  current.capture = capture;
  doc.documentElement.dataset.nativePageTransition = "";
  win.addEventListener("popstate", onBack);
  doc.addEventListener("visibilitychange", onPreference);
  media.addEventListener("change", onPreference);
  observer?.observe(doc.documentElement, { attributes: true, attributeFilter: ["data-reduce-motion"] });

  try {
    transition = doc.startViewTransition(() => {
      if (current.capture === capture) dispatch();
      return committed;
    });
    void transition.ready.catch(() => cancel(true));
    void transition.updateCallbackDone.catch(() => cancel(true));
    void transition.finished.then(cleanup, cleanup);
    return true;
  } catch {
    cleanup();
    return started;
  }
}

type Bounds = { left: number; top: number; right: number; bottom: number };
export function transitionBounds(rect: Bounds, width: number, height: number, headerBottom = 0, footerTop = height) {
  const left = Math.max(0, rect.left), top = Math.max(0, rect.top, headerBottom);
  const right = Math.min(width, rect.right), bottom = Math.min(height, rect.bottom, footerTop);
  return right > left && bottom > top ? { left, top, width: right - left, height: bottom - top } : null;
}

const loadMotion = () => import("motion/mini");

/** After ordinary router commits, animate only a clipped, noninteractive tint. */
export function playPageTransition(doc: Document, win: Window, content: HTMLElement, load = loadMotion) {
  if (prefersImmediatePage(doc, win)) return;
  const header = doc.querySelector<HTMLElement>(".app-main > .topbar, .public-header");
  const footer = doc.querySelector<HTMLElement>(".mobile-bottom-nav");
  const bounds = transitionBounds(content.getBoundingClientRect(), win.innerWidth, win.innerHeight,
    header?.getBoundingClientRect().bottom ?? 0, footer && footer.getBoundingClientRect().height > 0 ? footer.getBoundingClientRect().top : win.innerHeight);
  if (!bounds) return;
  const style = win.getComputedStyle(doc.documentElement);
  const duration = parseMotionTime(style.getPropertyValue("--motion-base")) / 1000;
  if (!duration) return;

  let stopped = false;
  let layer: HTMLElement | undefined;
  let animation: { cancel: () => void } | undefined;
  void load().then(({ animate }) => {
    if (stopped || !content.isConnected || prefersImmediatePage(doc, win)) return;
    layer = doc.createElement("div");
    layer.className = "app-page-transition";
    layer.setAttribute("aria-hidden", "true");
    const { left, top, width, height } = bounds;
    Object.assign(layer.style, { left: left + "px", top: top + "px", width: width + "px", height: height + "px" });
    doc.body.append(layer);
    const fade = animate(layer, { opacity: [.32, 0] }, { duration, ease: parseMotionEase(style.getPropertyValue("--ease-enter")) });
    animation = fade;
    return fade.then(() => layer?.remove());
  }).catch(() => layer?.remove());
  return () => {
    stopped = true;
    animation?.cancel();
    layer?.remove();
  };
}
