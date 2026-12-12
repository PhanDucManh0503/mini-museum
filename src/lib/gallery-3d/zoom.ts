/**
 * Zooming in the 3D room, as in Street View: the visitor stays where they are and the view narrows, so they can look
 * at the brush strokes of a painting from where they stand. Two fingers pinch on a phone, the wheel scrolls on a
 * computer. Pure maths, kept apart from the camera so it can be tested.
 *
 * Zoom is a magnification (1 = normal, 3 = three times closer), turned into the camera's vertical field of view.
 */

/** The camera's normal vertical field of view, in degrees (the Canvas default in gallery-3d.tsx). */
export const BASE_FOV = 70;
/** As close as a pinch or the wheel may go: about the size a painting fills when standing right in front of it. */
export const MAX_ZOOM = 3;
/** Above this the view counts as zoomed in, and a button to zoom back out is shown. */
export const ZOOMED_ABOVE = 1.05;

export function clampZoom(zoom: number): number {
  return Math.min(MAX_ZOOM, Math.max(1, zoom));
}

/** Field of view, in degrees, that magnifies the normal view `zoom` times. */
export function fovForZoom(zoom: number): number {
  const half = (BASE_FOV * Math.PI) / 360;
  return (Math.atan(Math.tan(half) / clampZoom(zoom)) * 360) / Math.PI;
}

/** Fingers moving apart zoom in by the same ratio, so the picture stays under the fingers. */
export function pinchZoom(zoom: number, fromDistance: number, toDistance: number): number {
  if (fromDistance <= 0 || toDistance <= 0) return clampZoom(zoom);
  return clampZoom((zoom * toDistance) / fromDistance);
}

/** Scrolling down (positive deltaY) zooms out, like maps. One wheel notch (about 100) is about 16 %. */
export function wheelZoom(zoom: number, deltaY: number): number {
  return clampZoom(zoom * Math.exp(-deltaY * 0.0015));
}
