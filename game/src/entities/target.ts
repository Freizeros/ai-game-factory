import { RoomId } from '../houseMap';

export interface TargetEntity {
  x: number;
  y: number;
  width: number;
  height: number;
  squashX: number;
  squashY: number;
  roomId: RoomId;
  targetRoom: RoomId;
  rage: number;
  isLured: boolean;
  archetype: 'road_rage' | 'corporate_boss' | 'annoying_tourist';
}

export function createTarget(archetype: TargetEntity['archetype']): TargetEntity {
  return { 
    x: 100, y: 100, width: 80, height: 120, squashX: 1, squashY: 1, 
    roomId: 'hallway', targetRoom: 'hallway', rage: 0, isLured: false, archetype 
  };
}

export function updateTarget(target: TargetEntity, dt: number, canvasWidth: number, canvasHeight: number): void {
  if (Math.random() < 0.005) {
    const rooms: RoomId[] = ['hallway', 'kitchen', 'living_room', 'bathroom'];
    target.targetRoom = rooms[Math.floor(Math.random() * rooms.length)];
  }
}

export function setLure(target: TargetEntity, pranksterRoomId: RoomId): void {
  target.isLured = true;
  target.targetRoom = pranksterRoomId;
}

export function renderTarget(ctx: CanvasRenderingContext2D, target: TargetEntity, w: number, h: number): void {}
