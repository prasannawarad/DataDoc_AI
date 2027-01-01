import { Marked } from "./Ink.jsx";

/** The score as a circled, handwritten grade. size: "s" (margins) or "l" (summary, home). A perfect one is blue: nothing is wrong. children go inside the circle. */
export function Grade({ score, size = "s", draw = false, delay = 0, children }) {
  return (
    <Marked mark="circle" seed={5} draw={draw} delay={delay} className={`grade grade--${size} ${score === 100 ? "grade--perfect" : ""}`}>
      {score}/100
      {children}
    </Marked>
  );
}
