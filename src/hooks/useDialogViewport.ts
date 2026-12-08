import { useEffect, type RefObject } from 'react';

/** Follow the visible viewport when a phone keyboard or browser chrome resizes it. */
export function useDialogViewport(ref: RefObject<HTMLDialogElement | null>, open: boolean) {
  useEffect(() => {
    if (!open) return;
    const update = () => {
      const viewport = window.visualViewport;
      ref.current?.style.setProperty('--dialog-height', `${viewport?.height ?? window.innerHeight}px`);
      ref.current?.style.setProperty('--dialog-offset-top', `${viewport?.offsetTop ?? 0}px`);
      if (ref.current?.contains(document.activeElement)) (document.activeElement as HTMLElement)?.scrollIntoView?.({block:'nearest'});
    };
    update(); window.visualViewport?.addEventListener('resize',update); window.visualViewport?.addEventListener('scroll',update);
    window.addEventListener('resize',update);
    return () => { window.visualViewport?.removeEventListener('resize',update); window.visualViewport?.removeEventListener('scroll',update); window.removeEventListener('resize',update); };
  }, [ref, open]);
}
