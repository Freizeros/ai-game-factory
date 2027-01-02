import { playSound } from './audio';
import { RoomId } from './houseMap';

export type TrapItemType = 'hotsauce' | 'soap' | 'glue' | 'airhorn';

export interface ArmedTrap {
  id: string;
  roomId: RoomId;
  targetItemId: string;
  trapType: TrapItemType;
  armed: boolean;
  comboCount: number;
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
    const soundMap: Record<TrapItemType, 'confetti' | 'slide' | 'boing' | 'honk'> = {
      hotsauce: 'confetti',
      soap: 'slide',
      glue: 'boing',
      airhorn: 'honk'
    };
    playSound(soundMap[trap.trapType]);
  } catch {}

  return { triggered: true, trap };
}
