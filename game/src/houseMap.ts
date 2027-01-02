export type RoomId = 'hallway' | 'kitchen' | 'living_room' | 'bathroom';

export interface TrapTargetItem {
  id: string;
  roomId: RoomId;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  defaultState: string;
}

export interface Room {
  id: RoomId;
  rect: (house: { x: number; y: number; width: number; height: number }) => { x: number; y: number; width: number; height: number };
}

export const HOUSE_ROOMS: Room[] = [];
export const HIDING_SPOTS: any[] = [];
export const COLLECTIBLE_SPAWNS: any[] = [];

export function getHouseRect(sw: number, sh: number) {
  return { x: 0, y: 0, width: sw, height: sh };
}

export const TRAP_TARGET_ITEMS: TrapTargetItem[] = [
  { id: 'sofa_whoopee', roomId: 'living_room', name: 'Luxury Sofa', x: 135, y: 120, width: 80, height: 40, defaultState: 'clean' },
  { id: 'soapy_floor', roomId: 'bathroom', name: 'Bathroom Tile', x: 90, y: 140, width: 90, height: 30, defaultState: 'dry' },
  { id: 'chili_coffee', roomId: 'kitchen', name: 'Coffee Maker', x: 110, y: 130, width: 50, height: 50, defaultState: 'normal' },
  { id: 'loose_stair', roomId: 'hallway', name: 'Staircase', x: 150, y: 110, width: 60, height: 40, defaultState: 'solid' },
];
