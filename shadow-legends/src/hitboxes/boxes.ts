/** Axis-aligned boxes in world metres: x,y = bottom-left corner. Hitbox (attack), Hurtbox (vulnerable), Pushbox (body). */
export interface Box { x: number; y: number; w: number; h: number }
export const overlap = (a: Box, b: Box) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
/** Convert a move-local box (cx forward offset, cy centre height, w, h) to world space for a fighter. */
export function toWorld(x: number, y: number, face: number, scale: number, cx: number, cy: number, w: number, h: number): Box {
    const c = x + cx * scale * face; return { x: c - (w * scale) / 2, y: y + (cy - h / 2) * scale, w: w * scale, h: h * scale };
}
