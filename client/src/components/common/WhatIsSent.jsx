import { useState } from "react";

/** The request itself, for people who want more than a sentence about it. getPayload runs only while this is open. */
export function WhatIsSent({ getPayload }) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <details className="sent" onToggle={(e) => setIsOpen(e.currentTarget.open)}>
      <summary>See exactly what is sent</summary>
      {isOpen && (
        <pre tabIndex={0} aria-label="What is sent to the AI">
          <code>{JSON.stringify(getPayload(), null, 1)}</code>
        </pre>
      )}
    </details>
  );
}
