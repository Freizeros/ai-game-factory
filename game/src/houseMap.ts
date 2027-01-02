export type RoomId = 'hallway' | 'kitchen' | 'living_room' | 'bathroom';
export type FloorId = 1 | 2;

export interface RoomRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface HouseRoom {
  id: RoomId;
  name: string;
  floor: FloorId;
  color: string;
  wallColor: string;
  floorColor: string;
  rect: (houseRect: RoomRect) => RoomRect;
}

export interface HidingSpot {
  id: string;
  roomId: RoomId;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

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

export interface CollectibleSpawn {
  id: string;
  roomId: RoomId;
  name: string;
  x: number;
  y: number;
}

export interface StairNode {
  id: string;
  fromRoom: RoomId;
  toRoom: RoomId;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
}

export const HOUSE_ROOMS: HouseRoom[] = [
  {
    id: 'living_room',
    name: 'Living Room',
    floor: 2,
    color: '#06b6d4',
    wallColor: '#083344',
    floorColor: '#155e75',
    rect: (h) => ({
      x: h.x + h.width * 0.03,
      y: h.y + h.height * 0.04,
      width: h.width * 0.45,
      height: h.height * 0.42,
    }),
  },
  {
    id: 'bathroom',
    name: 'Bathroom',
    floor: 2,
    color: '#3b82f6',
    wallColor: '#1e3a8a',
    floorColor: '#1d4ed8',
    rect: (h) => ({
      x: h.x + h.width * 0.52,
      y: h.y + h.height * 0.04,
      width: h.width * 0.45,
      height: h.height * 0.42,
    }),
  },
  {
    id: 'hallway',
    name: 'Hallway & Stairs',
    floor: 1,
    color: '#8b5cf6',
    wallColor: '#1e1b4b',
    floorColor: '#312e81',
    rect: (h) => ({
      x: h.x + h.width * 0.03,
      y: h.y + h.height * 0.52,
      width: h.width * 0.45,
      height: h.height * 0.42,
    }),
  },
  {
    id: 'kitchen',
    name: 'Kitchen',
    floor: 1,
    color: '#f97316',
    wallColor: '#431407',
    floorColor: '#7c2d12',
    rect: (h) => ({
      x: h.x + h.width * 0.52,
      y: h.y + h.height * 0.52,
      width: h.width * 0.45,
      height: h.height * 0.42,
    }),
  },
];

export const STAIR_NODES: StairNode[] = [
  {
    id: 'stairs_hall_to_living',
    fromRoom: 'hallway',
    toRoom: 'living_room',
    x: 0.28,
    y: 0.86,
    targetX: 0.28,
    targetY: 0.38,
  }
];

export const HIDING_SPOTS: HidingSpot[] = [
  { id: 'hide_closet', roomId: 'hallway', name: 'Coat Closet', x: 25, y: 15, width: 45, height: 75 },
  { id: 'hide_shower', roomId: 'bathroom', name: 'Shower Curtain', x: 40, y: 15, width: 50, height: 70 },
  { id: 'hide_sofa', roomId: 'living_room', name: 'Behind Sofa', x: 30, y: 20, width: 65, height: 50 },
];

export const TRAP_TARGET_ITEMS: TrapTargetItem[] = [
  { id: 'sofa_whoopee', roomId: 'living_room', name: 'Luxury Sofa', x: 120, y: 10, width: 70, height: 45, defaultState: 'clean' },
  { id: 'soapy_floor', roomId: 'bathroom', name: 'Bathroom Tile Floor', x: 70, y: 20, width: 80, height: 25, defaultState: 'dry' },
  { id: 'chili_coffee', roomId: 'kitchen', name: 'Coffee Maker', x: 90, y: 15, width: 40, height: 45, defaultState: 'normal' },
  { id: 'loose_stair', roomId: 'hallway', name: 'Staircase Step', x: 140, y: 10, width: 50, height: 35, defaultState: 'solid' },
];

export const COLLECTIBLE_SPAWNS: CollectibleSpawn[] = [
  { id: 'scrap_1', roomId: 'hallway', name: 'Shredded Scrap #1', x: 80, y: 20 },
  { id: 'scrap_2', roomId: 'kitchen', name: 'Shredded Scrap #2', x: 140, y: 20 },
  { id: 'scrap_3', roomId: 'living_room', name: 'Shredded Scrap #3', x: 110, y: 20 },
  { id: 'scrap_4', roomId: 'bathroom', name: 'Shredded Scrap #4', x: 100, y: 20 },
];

export interface HouseLayout {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function getHouseRect(screenWidth: number, screenHeight: number): HouseLayout {
  const isPortrait = screenHeight > screenWidth;
  if (isPortrait) {
    const width = Math.min(screenWidth - 24, 390);
    const height = Math.min(screenHeight * 0.65, 520);
    const x = (screenWidth - width) / 2;
    const y = 80;
    return { x, y, width, height };
  } else {
    const width = Math.min(screenWidth - 48, 860);
    const height = Math.min(screenHeight - 140, 480);
    const x = (screenWidth - width) / 2;
    const y = 70;
    return { x, y, width, height };
  }
}

export function getRoomRect(roomId: RoomId, screenWidth: number, screenHeight: number): RoomRect {
  const house = getHouseRect(screenWidth, screenHeight);
  const roomDef = HOUSE_ROOMS.find((r) => r.id === roomId);
  if (!roomDef) return house;
  return roomDef.rect(house);
}
