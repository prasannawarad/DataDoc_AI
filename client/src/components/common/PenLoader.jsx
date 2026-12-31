import { Ink } from "./Ink.jsx";

/** A pen line that keeps writing. Put it beside text that says what is happening. */
export function PenLoader() {
  return (
    <span className="pen-loader">
      <Ink type="wavy" width={52} height={8} seed={3} draw inline />
    </span>
  );
}
