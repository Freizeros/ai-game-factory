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
  targetItemId: string; // matches TrapTargetItem.id
  trapType: TrapItemType;
  armed: boolean;
  comboCount: number;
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
  hotsauce: {
    type: 'hotsauce',
    name: 'Ghost Pepper Sauce',
    icon: '🌶️',
    description: 'Extremely spicy! Makes targets sprint for water.'
  },
  soap: {
    type: 'soap',
    name: 'Super-Slide Soap',
    icon: '🧼',
    description: 'Slippery floor foam. Guaranteed wipeout.'
  },
  glue: {
    type: 'glue',
    name: 'Mega-Glop Glue',
    icon: '🧪',
    description: 'Super glue. Roots target in place momentarily.'
  },
  airhorn: {
    type: 'airhorn',
    name: 'Sneaky Airhorn',
    icon: '📢',
    description: 'Loud noise maker. Triggers instant panic.'
  }
};

export function createTrapItem(type: TrapItemType): TrapItem {
  const def = TRAP_ITEM_DEFINITIONS[type];
  return {
    id: 'item_' + Math.random().toString(36).substring(2, 9),
    type: def.type,
    name: def.name,
    icon: def.icon,
    description: def.description
  };
}

export function addInventoryItem(inventory: TrapInventoryState, item: TrapItem): boolean {
  for (let i = 0; i < inventory.slots.length; i++) {
    if (inventory.slots[i] === null) {
      inventory.slots[i] = item;
      try {
        playSound('ping');
      } catch {
        // audio fallback
      }
      return true;
    }
  }
  return false;
}

export function removeInventoryItem(inventory: TrapInventoryState, index: number): TrapItem | null {
  if (index < 0 || index >= inventory.slots.length) return null;
  const item = inventory.slots[index];
  inventory.slots[index] = null;
  if (item) {
    try {
      playSound('tapPrank');
    } catch {
      // audio fallback
    }
  }
  return item;
}

export function armTrap(
  armedTraps: ArmedTrap[],
  roomId: RoomId,
  targetItem: TrapTargetItem,
  item: TrapItem
): ArmedTrap {
  // Check if target item already has an armed trap in this room
  const existingIndex = armedTraps.findIndex(t => t.roomId === roomId && t.targetItemId === targetItem.id);
  
  const newTrap: ArmedTrap = {
    id: 'armed_' + Math.random().toString(36).substring(2, 9),
    roomId,
    targetItemId: targetItem.id,
    trapType: item.type,
    armed: true,
    comboCount: existingIndex >= 0 ? armedTraps[existingIndex].comboCount + 1 : 1
  };

  if (existingIndex >= 0) {
    armedTraps[existingIndex] = newTrap;
  } else {
    armedTraps.push(newTrap);
  }

  try {
    if (item.type === 'airhorn') {
      playSound('honk');
    } else if (item.type === 'soap') {
      playSound('slide');
    } else if (item.type === 'hotsauce') {
      playSound('confetti');
    } else {
      playSound('boing');
    }
  } catch {
    // audio fallback
  }

  return newTrap;
}

export function triggerTrap(
  armedTraps: ArmedTrap[],
  roomId: RoomId,
  targetItemId: string
): { triggered: boolean; trap?: ArmedTrap } {
  const index = armedTraps.findIndex(t => t.roomId === roomId && t.targetItemId === targetItemId && t.armed);
  if (index < 0) {
    return { triggered: false };
  }

  const trap = armedTraps[index];
  trap.armed = false;
  armedTraps.splice(index, 1);

  try {
    playSound('boing');
  } catch {
    // audio fallback
  }

  return { triggered: true, trap };
}

export function renderTrapInventoryUI(
  ctx: CanvasRenderingContext2D,
  inventory: TrapInventoryState,
  selectedIndex: number,
  x: number,
  y: number,
  slotSize: number = 52,
  spacing: number = 8
): void {
  ctx.save();
  for (let i = 0; i < inventory.maxSlots; i++) {
    const slotX = x + i * (slotSize + spacing);
    const slotY = y;
    const isSelected = i === selectedIndex;

    ctx.fillStyle = isSelected ? 'rgba(255, 204, 0, 0.3)' : 'rgba(30, 30, 40, 0.7)';
    ctx.strokeStyle = isSelected ? '#ffcc00' : 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = isSelected ? 3 : 2;

    ctx.beginPath();
    ctx.roundRect(slotX, slotY, slotSize, slotSize, 8);
    ctx.fill();
    ctx.stroke();

    const item = inventory.slots[i];
    if (item) {
      ctx.font = '24px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(item.icon, slotX + slotSize / 2, slotY + slotSize / 2, slotSize - 8);
    }
  }
  ctx.restore();
}
