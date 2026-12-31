import { Marked } from "./Ink.jsx";

/** The score as a circled, handwritten grade. size: "s" (margins) or "l" (summary, home). A perfect one is blue: nothing is wrong. */
export function Grade({ score, size = "s", draw = false, delay = 0 }) {
  return (
    <Marked mark="circle" seed={5} draw={draw} delay={delay} className={`grade grade--${size} ${score === 100 ? "grade--perfect" : ""}`}>
      {score}/100
    </Marked>
  );
}
