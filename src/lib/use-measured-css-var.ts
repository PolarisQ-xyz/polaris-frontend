import { useEffect, type RefObject } from 'react';

/** Scope the measurement to the sheet's container so routes cannot overwrite each other. */
export function useMeasuredCssVar(ref: RefObject<HTMLElement | null>, name: `--${string}`) {
  useEffect(() => {
    const element = ref.current;
    const container = element?.parentElement;
    if (!element || !container) return;
    const measure = () => container.style.setProperty(name, `${element.offsetHeight}px`);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => {
      observer.disconnect();
      container.style.removeProperty(name);
    };
  }, [ref, name]);
}
