import { useLayoutEffect, useRef, useState } from "react";
import { inkPaths } from "../../lib/ink.js";

const STROKE_SECONDS = 0.4;

/**
 * One pen mark as an SVG of a known size, on top of its (positioned) parent. Hidden from screen readers.
 * draw: animate it once. delay: seconds before it starts. inline: takes its own space, for use as an icon.
 */
export function Ink({ type, width, height, seed = 1, draw = false, delay = 0, inline = false }) {
  const paths = inkPaths(type, width, height, seed);
  return (
    <svg className={`ink ${draw ? "ink--draw" : ""} ${inline ? "ink--inline" : ""}`} width={width} height={height} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
      {paths.map((d, i) => (
        <path
          key={i}
          d={d}
          pathLength="1"
          style={draw ? { animationDelay: `${delay + (i * STROKE_SECONDS) / paths.length}s`, animationDuration: `${STROKE_SECONDS / Math.sqrt(paths.length)}s` } : undefined}
        />
      ))}
    </svg>
  );
}

/** The size of an element, kept up to date (fonts load late, columns get wider). */
export function useSize(ref) {
  const [size, setSize] = useState(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const measure = () => setSize((old) => (old?.width === el.offsetWidth && old.height === el.offsetHeight ? old : { width: el.offsetWidth, height: el.offsetHeight }));
    measure();
    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);
  return size;
}

/** Text with a pen mark drawn to fit it: <Marked mark="under">red pen</Marked>. Other props go to the element. */
export function Marked({ as: Tag = "span", mark, seed, draw, delay, className = "", children, ...rest }) {
  const ref = useRef(null);
  const size = useSize(ref);
  return (
    <Tag ref={ref} className={`marked ${className}`} {...rest}>
      {children}
      {size?.width > 0 && <Ink type={mark} {...size} seed={seed} draw={draw} delay={delay} />}
    </Tag>
  );
}
