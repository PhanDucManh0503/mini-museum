import { expect, test } from "vitest";
import { BASE_FOV, MAX_ZOOM, clampZoom, fovForZoom, pinchZoom, wheelZoom } from "./zoom";

test("zoom 1 is the normal view, and more zoom narrows the view", () => {
  expect(fovForZoom(1)).toBeCloseTo(BASE_FOV);
  expect(fovForZoom(2)).toBeLessThan(fovForZoom(1.5));
  // Twice the magnification is half the tangent of the half-angle, not half the angle.
  const t = (z: number) => Math.tan((fovForZoom(z) * Math.PI) / 360);
  expect(t(1) / t(2)).toBeCloseTo(2);
});

test("never zooms out past normal, nor in past the limit", () => {
  expect(clampZoom(0.4)).toBe(1);
  expect(clampZoom(10)).toBe(MAX_ZOOM);
  expect(fovForZoom(10)).toBeCloseTo(fovForZoom(MAX_ZOOM));
});

test("a pinch follows the fingers, and two opposite pinches cancel out", () => {
  expect(pinchZoom(1, 100, 150)).toBeCloseTo(1.5);
  expect(pinchZoom(pinchZoom(1.5, 100, 160), 160, 100)).toBeCloseTo(1.5);
  expect(pinchZoom(2, 100, 50)).toBe(1);
  expect(pinchZoom(2, 0, 50)).toBe(2);
});

test("the wheel zooms in scrolling up, out scrolling down, by the same step", () => {
  const z = wheelZoom(1, -100);
  expect(z).toBeGreaterThan(1);
  expect(wheelZoom(z, 100)).toBeCloseTo(1);
  expect(wheelZoom(1, 100)).toBe(1);
});
