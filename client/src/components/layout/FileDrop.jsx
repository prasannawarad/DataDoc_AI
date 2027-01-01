import { useEffect, useState } from "react";
import { useDataDoc } from "../../context/DataDocContext.jsx";

const hasFiles = (e) => [...(e.dataTransfer?.types ?? [])].includes("Files");

/**
 * Opens the main CSV from anywhere: the one hidden file input (fileInputRef.current.click() opens the chooser), and
 * drops on any part of any page. While a file is held over the window, the whole page says so.
 */
export function FileDrop() {
  const { fileInputRef, handleFileUpload, handleDrop, fileName } = useDataDoc();
  const [isOver, setIsOver] = useState(false);

  useEffect(() => {
    const over = (e) => {
      if (!hasFiles(e)) return; // Dragging text or a link is none of our business.
      e.preventDefault();
      setIsOver(true);
    };
    // Leaving the window has no relatedTarget. Moving between elements has one.
    const leave = (e) => !e.relatedTarget && setIsOver(false);
    const drop = (e) => {
      setIsOver(false);
      if (e.dataTransfer?.files?.length) handleDrop(e);
    };
    const events = { dragenter: over, dragover: over, dragleave: leave, drop };
    for (const [name, listener] of Object.entries(events)) window.addEventListener(name, listener);
    return () => {
      for (const [name, listener] of Object.entries(events)) window.removeEventListener(name, listener);
    };
  }, [handleDrop]);

  return (
    <>
      <input ref={fileInputRef} type="file" accept=".csv,.tsv,.txt" aria-label="CSV file" onChange={handleFileUpload} hidden />
      {isOver && (
        <div className="drop-over">
          <p className="drop-over-title">Drop it. We&apos;ll mark it up.</p>
          <p>{fileName ? `It opens in place of ${fileName}.` : "It is read in this browser."}</p>
        </div>
      )}
    </>
  );
}
