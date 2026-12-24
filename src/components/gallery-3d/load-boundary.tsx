"use client";

import { Component, type ReactNode } from "react";

/** Waits before trying a failed file again: soon (a blip), then once more. After that, on the next visit. */
const RETRY_MS = [1000, 6000];

/**
 * Keeps one picture or model that fails to load from taking the whole 3D room down with it (uncaught, the error
 * leaves the canvas and the page's error screen replaces the room): shows `fallback` in its place and tries again.
 *
 * The loaders remember a failure for good, so `clear` must forget it (useTexture.clear, useGLTF.clear) or every
 * later try fails at once without asking the network.
 */
export class LoadBoundary extends Component<
  {
    clear: () => void;
    fallback?: ReactNode;
    /** Called instead of trying again, for something not worth showing late. */
    onFail?: () => void;
    children: ReactNode;
  },
  { failed: boolean }
> {
  state = { failed: false };
  private tries = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.clear();
    if (this.props.onFail) return this.props.onFail();
    const wait = RETRY_MS[this.tries++];
    if (wait === undefined) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.setState({ failed: false }), wait);
  }

  componentWillUnmount() {
    clearTimeout(this.timer);
  }

  render() {
    return this.state.failed ? (this.props.fallback ?? null) : this.props.children;
  }
}
