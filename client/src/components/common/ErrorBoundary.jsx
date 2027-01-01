import { Component } from "react";
import { PageMessage } from "./PageMessage.jsx";

/**
 * Catches a crash while drawing a page. The data lives in the context above it, so nothing is lost.
 * App.jsx gives it the path as its key, so opening another page starts fresh.
 */
export class ErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <PageMessage
        role="alert"
        text="oops"
        mark="wavy"
        title="This page ran into a problem"
        actions={
          <button type="button" className="btn" onClick={() => this.setState({ failed: false })}>
            Try again
          </button>
        }
      >
        <p>Your file and query history are still here. Open another page, or try again.</p>
      </PageMessage>
    );
  }
}
