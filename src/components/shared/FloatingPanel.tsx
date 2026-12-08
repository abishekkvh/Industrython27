import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';

/** Fixed viewport positioning avoids clipped ancestors and flips above an anchor when needed. */
export function FloatingPanel({ anchor, className, label, onClose, children, role = 'dialog' }: {
  anchor: RefObject<HTMLElement | null>; className: string; label: string; onClose: () => void;
  children: ReactNode; role?: 'dialog' | 'menu';
}) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const [position, setPosition] = useState({ left: 0, top: 0, maxHeight: 500, visible: false });
  useLayoutEffect(() => {
    const place = () => {
      const panel = ref.current, trigger = anchor.current;
      if (!panel || !trigger) return;
      const viewport = window.visualViewport;
      const leftEdge = viewport?.offsetLeft ?? 0, topEdge = viewport?.offsetTop ?? 0;
      const width = viewport?.width ?? window.innerWidth, height = viewport?.height ?? window.innerHeight;
      const rect = trigger.getBoundingClientRect();
      const gutter = 12, gap = 10, panelWidth = panel.getBoundingClientRect().width;
      const below = topEdge + height - rect.bottom - gap - gutter;
      const above = rect.top - topEdge - gap - gutter;
      const flip = below < Math.min(panel.scrollHeight, 260) && above > below;
      const maxHeight = Math.max(44, (flip ? above : below));
      const actualHeight = Math.min(panel.scrollHeight, maxHeight);
      setPosition({ left: Math.max(leftEdge + gutter, Math.min(rect.right - panelWidth, leftEdge + width - panelWidth - gutter)),
        top: flip ? Math.max(topEdge + gutter, rect.top - gap - actualHeight) : Math.max(topEdge + gutter, rect.bottom + gap), maxHeight, visible: true });
    };
    place();
    const resize = new ResizeObserver(place); if (ref.current) resize.observe(ref.current);
    window.addEventListener('resize', place); window.addEventListener('scroll', place, true);
    window.visualViewport?.addEventListener('resize', place); window.visualViewport?.addEventListener('scroll', place);
    const outside = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node) && !anchor.current?.contains(e.target as Node)) closeRef.current();
    };
    const keyboard = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); closeRef.current(); anchor.current?.focus(); }
      if (role === 'menu' && ['ArrowDown','ArrowUp','Home','End'].includes(e.key)) {
        e.preventDefault(); const items=Array.from(ref.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
        const current=items.indexOf(document.activeElement as HTMLElement);
        items[e.key==='Home'?0:e.key==='End'?items.length-1:(current+(e.key==='ArrowUp'?-1:1)+items.length)%items.length]?.focus();
      }
    };
    document.addEventListener('pointerdown',outside); document.addEventListener('keydown',keyboard);
    return () => {
      resize.disconnect(); window.removeEventListener('resize',place); window.removeEventListener('scroll',place,true);
      window.visualViewport?.removeEventListener('resize',place); window.visualViewport?.removeEventListener('scroll',place);
      document.removeEventListener('pointerdown',outside); document.removeEventListener('keydown',keyboard);
    };
  }, [anchor, role]);
  useLayoutEffect(() => {
    if (position.visible) ref.current?.querySelector<HTMLElement>('button, a[href], input, [tabindex="0"]')?.focus({preventScroll:true});
  }, [position.visible]);
  return createPortal(<div ref={ref} className={`${className} floating-panel`} role={role} aria-label={label}
    style={{position:'fixed',left:position.left,top:position.top,maxHeight:position.maxHeight,visibility:position.visible?'visible':'hidden'}}>{children}</div>,document.body);
}
