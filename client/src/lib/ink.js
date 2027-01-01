/**
 * The red pen: shapes drawn by hand around a box of a given size. Each function returns SVG path data. The same
 * seed always gives the same wobble, so a mark doesn't change shape when React draws it again.
 */
const randomFrom = (seed) => {
  let state = seed;
  return () => (state = (state * 16807) % 2147483647) / 2147483647;
};
const f = (n) => n.toFixed(1);

/** A smooth curve through the points (Catmull-Rom, written as Bézier curves). */
function smooth(points) {
  return points.reduce((d, [x, y], i) => {
    if (!i) return `M${f(x)} ${f(y)}`;
    const [ax, ay] = points[i - 1];
    const [zx, zy] = points[i - 2] ?? points[i - 1];
    const [nx, ny] = points[i + 1] ?? points[i];
    return `${d}C${f(ax + (x - zx) / 6)} ${f(ay + (y - zy) / 6)} ${f(x - (nx - ax) / 6)} ${f(y - (ny - ay) / 6)} ${f(x)} ${f(y)}`;
  }, "");
}

const steps = (n, point) => Array.from({ length: n + 1 }, (_, i) => point(i / n, i));

const SHAPES = {
  circle: (w, h, r) => [
    smooth(steps(17, (t) => {
      const angle = -2.3 + t * 7.3; // A little more than once around, like a real pen.
      const size = 1 + t * 0.09 + (r() - 0.5) * 0.05;
      return [w / 2 + Math.cos(angle) * (w / 2 + 10) * size, h / 2 + Math.sin(angle) * (h / 2 + 3) * size];
    })),
  ],
  strike: (w, h, r) => [smooth(steps(9, (t) => [-6 + t * (w + 12), h / 2 + (r() - 0.5) * Math.min(5, w / 14) - (t - 0.5) * 5]))],
  caps: (w, h, r) => [0, 1, 2].map((i) => smooth([[-2 + r() * 2, h + 1 + i * 4], [8, h + i * 4 + r() * 1.5], [15 + r() * 3, h - 0.5 + i * 4]])),
  wavy: (w, h, r) => [smooth(steps(Math.max(6, Math.round(w / 5)), (t, i) => [-4 + t * (w + 8), h + 2 + (i % 2 ? 3.2 : -2.4) + (r() - 0.5)]))],
  box: (w, h, r) => {
    const j = () => f((r() - 0.5) * 4);
    const near = (n) => f(n + (r() - 0.5) * 4);
    return [`M${j()} ${j()}L${near(w)} ${j()}L${near(w)} ${near(h)}L${j()} ${near(h)}L${j()} ${near(-3)}`];
  },
  under: (w, h, r) => [
    smooth([[-4, h + 2], [w * 0.3, h - 1 + r() * 2], [w * 0.7, h + 1], [w + 6, h - 3]]),
    smooth([[w * 0.12, h + 7], [w * 0.5, h + 5], [w * 0.92, h + 5]]),
  ],
  tick: (w, h) => [smooth([[1, h * 0.55], [w * 0.34, h * 0.95], [w * 0.55, h * 0.45], [w, 0]])],
  arrow: (w, h) => [smooth([[w, h * 0.35], [w * 0.55, h * 0.2], [3, h * 0.62]]), `M12 ${f(h * 0.28)}L2 ${f(h * 0.64)}L14 ${f(h * 0.86)}`],
};

export const INK_TYPES = Object.keys(SHAPES);

/** @returns {string[]} one path per pen stroke, in the order they are drawn */
export function inkPaths(type, width, height, seed = 1) {
  return SHAPES[type](width, height, randomFrom(Math.abs(Math.trunc(seed)) * 7919 + 13));
}
