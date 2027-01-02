import { RoomId } from '../houseMap';
import { triggerScreenShake } from '../screenShake';

export interface TargetEntity {
  x: number;
  y: number;
  width: number;
  height: number;
  squashX: number;
  squashY: number;
  roomId: RoomId;
  rage: number;
  isLured: boolean;
  archetype: 'road_rage' | 'corporate_boss' | 'annoying_tourist';
}

export function createTarget(archetype: TargetEntity['archetype']): TargetEntity {
  return { x: 100, y: 100, width: 60, height: 100, squashX: 1, squashY: 1, roomId: 'hallway', rage: 0, isLured: false, archetype };
}

export function updateTarget(target: TargetEntity, dt: number, canvasWidth: number, canvasHeight: number): void {}

export function hitTarget(target: TargetEntity, damage: number): void {
  target.rage += damage;
  triggerScreenShake(10, 0.3);
}

export function renderTarget(ctx: CanvasRenderingContext2D, target: TargetEntity, w: number, h: number): void {}

export function setLure(target: TargetEntity, pranksterRoomId: RoomId): void {
  target.isLured = true;
}
