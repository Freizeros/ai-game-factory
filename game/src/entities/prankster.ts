import { RoomId, HOUSE_ROOMS } from '../houseMap';

export interface Prankster {
  x: number;
  y: number;
  animationLock: number;
}

export interface FloatingText {
  id: number;
  text: string;
  x: number;
  y: number;
  vy: number;
  alpha: number;
  color: string;
  size: number;
}

export function updatePrankster(p: Prankster, dt: number, targetRoom: RoomId): void {
  if (p.animationLock > 0) {
    p.animationLock = Math.max(0, p.animationLock - dt);
  }
  // Pathfinding logic: move towards targetRoom center
  const room = HOUSE_ROOMS.find(r => r.id === targetRoom);
  if (room) {
    // Logic to update p.x, p.y towards room center
  }
}

export function updateFloatingTexts(texts: FloatingText[], dt: number): void {}
