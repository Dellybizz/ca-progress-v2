"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { useEffect, useEffectEvent, useRef, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { lockDocumentScroll } from "@/lib/design/scroll-lock";
import { Icon } from "./icon";

type OverlayProps = { open: boolean; onClose: () => void; title: string; description?: string; children: ReactNode };
type Kind = "modal" | "drawer" | "sheet";

function Overlay({ open, onClose, title, description, children, kind }: OverlayProps & { kind: Kind }) {
  const effectClose = useEffectEvent(onClose);
  const pathname = usePathname();
  const previousPath = useRef(pathname);
  const returnFocus = useRef<HTMLElement>(null);
  const lock = useRef<ReturnType<typeof lockDocumentScroll> | null>(null);

  useEffect(() => {
    if (previousPath.current === pathname) return;
    previousPath.current = pathname;
    if (open) effectClose();
  }, [pathname, open]);

  useEffect(() => {
    if (!open) return;
    const scrollLock = lockDocumentScroll(document);
    lock.current = scrollLock;
    const onBack = () => { if (scrollLock.isTop()) effectClose(); };
    window.addEventListener("popstate", onBack);
    return () => {
      window.removeEventListener("popstate", onBack);
      scrollLock.release();
      lock.current = null;
    };
  }, [open]);

  const fullscreenHost = typeof document !== "undefined"
    ? document.fullscreenElement as HTMLElement | null
    : null;

  return <Dialog.Root open={open} onOpenChange={next => { if (open && !next) onClose(); }}>
    <Dialog.Portal container={fullscreenHost ?? undefined}>
      <Dialog.Overlay data-slot="dialog-overlay" className={`ui-overlay ui-overlay--${kind}`}>
        <Dialog.Content asChild {...(!description ? { "aria-describedby": undefined } : {})} aria-modal="true"
          onEscapeKeyDown={event => { if (lock.current && !lock.current.isTop()) event.preventDefault(); }}
          onOpenAutoFocus={() => {
            returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
          }}
          onCloseAutoFocus={event => {
            event.preventDefault();
            const opener = returnFocus.current;
            returnFocus.current = null;
            const activeDialog = document.activeElement?.closest('[aria-modal="true"]');
            if (opener?.isConnected && (!activeDialog || activeDialog === event.target || activeDialog.contains(opener))) {
              opener.focus({ preventScroll: true });
            }
          }}>
          <section data-slot="dialog-content" className={`ui-dialog ui-dialog--${kind}`}>
            <header inert={!open}>
              <div><span className="ui-dialog__eyebrow">CA Progress</span><Dialog.Title asChild><h2>{title}</h2></Dialog.Title></div>
              <Dialog.Close asChild><button type="button" className="ui-icon-button" aria-label={`Close ${title}`}><Icon name="close" /></button></Dialog.Close>
            </header>
            <div className="ui-dialog__body" inert={!open}>{description && <Dialog.Description>{description}</Dialog.Description>}{children}</div>
          </section>
        </Dialog.Content>
      </Dialog.Overlay>
    </Dialog.Portal>
  </Dialog.Root>;
}

export function Modal(props: OverlayProps) { return <Overlay {...props} kind="modal" />; }
export function Drawer(props: OverlayProps) { return <Overlay {...props} kind="drawer" />; }
export function BottomSheet(props: OverlayProps) { return <Overlay {...props} kind="sheet" />; }
