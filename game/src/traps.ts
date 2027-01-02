import { playSound } from './audio';
import { RoomId, TrapTargetItem } from './houseMap';

export type TrapItemType = 'hotsauce' | 'soap' | 'glue' | 'airhorn';

export interface TrapItem {
  id: string;
  type: TrapItemType;
  name: string;
  icon: string;
  description: string;
}

export interface ArmedTrap {
  id: string;
  roomId: RoomId;
  targetItemId: string;
  trapType: TrapItemType;
  armed: boolean;
  comboCount: number;
  pulse: number;
}

export interface TrapInventoryState {
  slots: (TrapItem | null)[];
  maxSlots: number;
}

export function createInitialInventory(maxSlots: number = 4): TrapInventoryState {
  const slots: (TrapItem | null)[] = [];
  for (let i = 0; i < maxSlots; i++) {
    slots.push(null);
  }
  return { slots, maxSlots };
}

export const TRAP_ITEM_DEFINITIONS: Record<TrapItemType, Omit<TrapItem, 'id'>> = {
  hotsauce: { type: 'hotsauce', name: 'Ghost Pepper Sauce', icon: '🌶️', description: 'Extremely spicy!' },
  soap: { type: 'soap', name: 'Super-Slide Soap', icon: '🧼', description: 'Slippery floor foam.' },
  glue: { type: 'glue', name: 'Mega-Glop Glue', icon: '🧪', description: 'Super glue.' },
  airhorn: { type: 'airhorn', name: 'Sneaky Airhorn', icon: '📢', description: 'Loud noise maker.' }
};

export function createTrapItem(type: TrapItemType): TrapItem {
  const def = TRAP_ITEM_DEFINITIONS[type];
  return { id: 'item_' + Math.random().toString(36).substring(2, 9), ...def };
}

export function triggerTrap(
  armedTraps: ArmedTrap[],
  roomId: RoomId,
  targetItemId: string,
  pranksterRoomId: RoomId
): { triggered: boolean; trap?: ArmedTrap } {
  if (roomId !== pranksterRoomId) return { triggered: false };
  
  const index = armedTraps.findIndex(t => t.roomId === roomId && t.targetItemId === targetItemId && t.armed);
  if (index < 0) return { triggered: false };

  const trap = armedTraps[index];
  trap.armed = false;
  armedTraps.splice(index, 1);

  try {
    const soundMap: Record<TrapItemType, any> = {
      hotsauce: 'confetti',
      soap: 'slide',
      glue: 'boing',
      airhorn: 'honk'
    };
    playSound(soundMap[trap.trapType]);
  } catch {}

  return { triggered: true, trap };
}

export function renderTrapInventoryUI(ctx: CanvasRenderingContext2D, inventory: TrapInventoryState, selectedIndex: number, x: number, y: number, slotSize: number = 52, spacing: number = 8): void {
  ctx.save();
  for (let i = 0; i < inventory.maxSlots; i++) {
    const slotX = x + i * (slotSize + spacing);
    const isSelected = i === selectedIndex;
    ctx.fillStyle = isSelected ? 'rgba(255, 204, 0, 0.3)' : 'rgba(30, 30, 40, 0.7)';
    ctx.strokeStyle = isSelected ? '#ffcc00' : 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = isSelected ? 3 : 2;
    ctx.beginPath();
    ctx.roundRect(slotX, y, slotSize, slotSize, 8);
    ctx.fill();
    ctx.stroke();
    const item = inventory.slots[i];
    if (item) {
      ctx.font = '24px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(item.icon, slotX + slotSize / 2, y + slotSize / 2);
    }
  }
  ctx.restore();
}

export function renderArmedTrapGlow(ctx: CanvasRenderingContext2D, x: number, y: number, time: number): void {
  const alpha = 0.3 + Math.sin(time * 5) * 0.2;
  ctx.save();
  ctx.fillStyle = `rgba(255, 204, 0, ${alpha})`;
  ctx.beginPath();
  ctx.arc(x, y, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
