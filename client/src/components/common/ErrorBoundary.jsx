import { Component } from "react";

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
      <div className="dd-card" role="alert">
        <h1 className="dd-page-title">This page ran into a problem</h1>
        <p className="dd-page-desc">Your file and query history are still here. Open another page above, or try again.</p>
        <button type="button" className="dd-btn-quiet dd-retry" onClick={() => this.setState({ failed: false })}>
          Try again
        </button>
      </div>
    );
  }
}
