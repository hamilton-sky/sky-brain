import { describe, expect, it } from "vitest";
import { place } from "./GoalPeek.tsx";

const win = { width: 1200, height: 840 };
const card = (top: number, bottom: number) => ({
  top,
  bottom,
  left: 650,
  width: 240,
});

describe("place", () => {
  it("opens below the card when it fits", () => {
    const p = place(card(400, 560), 150, win);
    expect(p.top).toBe(566);
    expect(p.bottom).toBeUndefined();
    expect(p.maxHeight).toBe(266);
    expect(p.left).toBe(658);
    expect(p.width).toBe(224);
  });

  it("flips above when below has no room but above does", () => {
    const p = place(card(500, 700), 200, win);
    expect(p.top).toBeUndefined();
    expect(p.bottom).toBe(win.height - 494);
    expect(p.maxHeight).toBe(320);
  });

  it("takes the roomier side and shrinks when neither side fits", () => {
    const below = place(card(150, 300), 400, { width: 1200, height: 700 });
    expect(below.top).toBe(306);
    expect(below.maxHeight).toBe(320);
    const above = place(card(300, 620), 400, { width: 1200, height: 700 });
    expect(above.bottom).toBe(700 - 294);
    expect(above.maxHeight).toBe(222);
  });

  it("stays inside a narrow window", () => {
    const p = place(card(100, 200), 100, { width: 700, height: 800 });
    expect(p.left + p.width).toBeLessThanOrEqual(700 - 8);
  });
});
