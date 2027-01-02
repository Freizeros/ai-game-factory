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

export function updateFloatingTexts(texts: FloatingText[], dt: number): void {}
