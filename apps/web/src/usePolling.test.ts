import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startPolling, type PageVisibility } from "./usePolling.ts";

class FakePage implements PageVisibility {
  visibilityState = "visible";
  private fns = new Set<() => void>();
  addEventListener(_: "visibilitychange", fn: () => void) {
    this.fns.add(fn);
  }
  removeEventListener(_: "visibilitychange", fn: () => void) {
    this.fns.delete(fn);
  }
  set(state: "visible" | "hidden") {
    this.visibilityState = state;
    for (const fn of this.fns) fn();
  }
}

describe("startPolling (D86)", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("reads at once and every interval while visible", () => {
    const read = vi.fn();
    const stop = startPolling(read, 1000, new FakePage(), Date.now);
    expect(read).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(3000);
    expect(read).toHaveBeenCalledTimes(4);
    stop();
    vi.advanceTimersByTime(3000);
    expect(read).toHaveBeenCalledTimes(4);
  });

  it("asks nothing while the page is hidden", () => {
    const read = vi.fn();
    const page = new FakePage();
    startPolling(read, 1000, page, Date.now);
    page.set("hidden");
    vi.advanceTimersByTime(60_000);
    expect(read).toHaveBeenCalledTimes(1);
  });

  it("reads at once on return after a full interval, not before", () => {
    const read = vi.fn();
    const page = new FakePage();
    startPolling(read, 1000, page, Date.now);
    page.set("hidden");
    vi.advanceTimersByTime(500);
    page.set("visible");
    expect(read).toHaveBeenCalledTimes(1);
    page.set("hidden");
    vi.advanceTimersByTime(5000);
    page.set("visible");
    expect(read).toHaveBeenCalledTimes(2);
  });

  it("a page that starts hidden reads once and waits", () => {
    const read = vi.fn();
    const page = new FakePage();
    page.visibilityState = "hidden";
    startPolling(read, 1000, page, Date.now);
    vi.advanceTimersByTime(10_000);
    expect(read).toHaveBeenCalledTimes(1);
  });
});
