import { RoomId } from '../houseMap';
import { triggerScreenShake } from '../screenShake';
import { FloatingText } from './prankster';
import { spawnFloatingNumber } from '../ui/floatingNumbers';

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

export function hitTarget(target: TargetEntity, damage: number, floatingTexts: FloatingText[]): void {
  target.rage += damage;
  triggerScreenShake(15, 0.4);
  spawnFloatingNumber(floatingTexts, {
    text: `PRANKED! +${damage}`,
    x: target.x,
    y: target.y - 50,
    color: '#ffcc00',
    size: 28
  });
}

export function renderTarget(ctx: CanvasRenderingContext2D, target: TargetEntity, w: number, h: number): void {}

export function setLure(target: TargetEntity, pranksterRoomId: RoomId): void {
  target.isLured = true;
}
