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

export const HOUSE_ROOMS: Room[] = [
  {
    id: 'hallway',
    rect: (h) => ({ x: h.x, y: h.y, width: h.width * 0.5, height: h.height * 0.5 })
  },
  {
    id: 'kitchen',
    rect: (h) => ({ x: h.x + h.width * 0.5, y: h.y, width: h.width * 0.5, height: h.height * 0.5 })
  },
  {
    id: 'living_room',
    rect: (h) => ({ x: h.x, y: h.y + h.height * 0.5, width: h.width * 0.5, height: h.height * 0.5 })
  },
  {
    id: 'bathroom',
    rect: (h) => ({ x: h.x + h.width * 0.5, y: h.y + h.height * 0.5, width: h.width * 0.5, height: h.height * 0.5 })
  }
];

export const HIDING_SPOTS: Array<{ id: string; roomId: RoomId; x: number; y: number; width: number; height: number }> = [
  { id: 'hall_closet', roomId: 'hallway', x: 20, y: 40, width: 45, height: 70 },
  { id: 'kitchen_pantry', roomId: 'kitchen', x: 20, y: 40, width: 45, height: 70 },
  { id: 'living_curtain', roomId: 'living_room', x: 20, y: 40, width: 45, height: 70 },
  { id: 'bath_tub', roomId: 'bathroom', x: 20, y: 40, width: 45, height: 70 }
];

export const COLLECTIBLE_SPAWNS: Array<{ id: string; roomId: RoomId; x: number; y: number }> = [
  { id: 'scrap_1', roomId: 'hallway', x: 100, y: 80 },
  { id: 'scrap_2', roomId: 'kitchen', x: 120, y: 90 },
  { id: 'scrap_3', roomId: 'living_room', x: 110, y: 100 },
  { id: 'scrap_4', roomId: 'bathroom', x: 100, y: 90 }
];

export function getHouseRect(sw: number, sh: number) {
  // Fit 16:9 or 9:16 cleanly with 2-floor cross-section aspect ratio (~4:3 or 16:10 arena box)
  const maxW = sw * 0.96;
  const maxH = sh * 0.72;
  const targetAspect = 1.33; // 4:3 dollhouse layout
  
  let width = maxW;
  let height = width / targetAspect;
  
  if (height > maxH) {
    height = maxH;
    width = height * targetAspect;
  }
  
  const x = (sw - width) / 2;
  const y = (sh - height) / 2 + 10;
  return { x, y, width, height };
}

export const TRAP_TARGET_ITEMS: TrapTargetItem[] = [
  { id: 'sofa_whoopee', roomId: 'living_room', name: 'Luxury Sofa', x: 135, y: 120, width: 80, height: 40, defaultState: 'clean' },
  { id: 'soapy_floor', roomId: 'bathroom', name: 'Bathroom Tile', x: 90, y: 140, width: 90, height: 30, defaultState: 'dry' },
  { id: 'chili_coffee', roomId: 'kitchen', name: 'Coffee Maker', x: 110, y: 130, width: 50, height: 50, defaultState: 'normal' },
  { id: 'loose_stair', roomId: 'hallway', name: 'Staircase', x: 150, y: 110, width: 60, height: 40, defaultState: 'solid' },
];
