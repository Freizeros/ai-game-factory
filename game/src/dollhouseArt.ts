import { HOUSE_ROOMS, HIDING_SPOTS, TRAP_TARGET_ITEMS, COLLECTIBLE_SPAWNS, getHouseRect } from './houseMap';

export interface DollhouseRenderState {
  activeHidingSpot?: string;
  triggeredTraps?: Record<string, boolean>;
  collectedScraps?: Record<string, boolean>;
}

let cachedHouseImg: HTMLImageElement | null = null;
let houseImgAttempted = false;

function getHouseImage(): HTMLImageElement | null {
  if (!houseImgAttempted) {
    houseImgAttempted = true;
    cachedHouseImg = new Image();
    cachedHouseImg.src = './assets/arena-1-house.png';
  }
  return cachedHouseImg && cachedHouseImg.complete && cachedHouseImg.naturalWidth > 0 ? cachedHouseImg : null;
}

export function renderDollhouse(
  ctx: CanvasRenderingContext2D,
  screenWidth: number,
  screenHeight: number,
  state: DollhouseRenderState = {}
): void {
  const house = getHouseRect(screenWidth, screenHeight);
  const houseImg = getHouseImage();

  ctx.save();

  if (houseImg) {
    ctx.drawImage(houseImg, house.x, house.y, house.width, house.height);
  } else {
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.roundRect(house.x, house.y, house.width, house.height, 8);
    ctx.fill();
  }

  for (const spot of HIDING_SPOTS) {
    const room = HOUSE_ROOMS.find((r) => r.id === spot.roomId);
    if (!room) continue;
    const r = room.rect(house);
    const sx = r.x + spot.x;
    const sy = r.y + r.height * 0.75 - spot.height;
    const isInside = state.activeHidingSpot === spot.id;
    ctx.fillStyle = isInside ? 'rgba(34, 197, 94, 0.3)' : 'transparent';
    ctx.strokeStyle = isInside ? '#86efac' : 'transparent';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(sx, sy, spot.width, spot.height, 6);
    ctx.fill();
    ctx.stroke();
  }

  for (const trap of TRAP_TARGET_ITEMS) {
    const room = HOUSE_ROOMS.find((r) => r.id === trap.roomId);
    if (!room) continue;
    const r = room.rect(house);
    const tx = r.x + trap.x;
    const ty = r.y + r.height * 0.75 - trap.height + trap.y;
    const isTriggered = state.triggeredTraps?.[trap.id];
    ctx.fillStyle = isTriggered ? 'rgba(239, 68, 68, 0.4)' : 'rgba(234, 179, 8, 0.2)';
    ctx.beginPath();
    ctx.roundRect(tx, ty, trap.width, trap.height, 6);
    ctx.fill();
  }

  for (const scrap of COLLECTIBLE_SPAWNS) {
    if (state.collectedScraps?.[scrap.id]) continue;
    const room = HOUSE_ROOMS.find((r) => r.id === scrap.roomId);
    if (!room) continue;
    const r = room.rect(house);
    const scx = r.x + scrap.x;
    const scy = r.y + r.height * 0.75 - 15 + scrap.y;
    ctx.fillStyle = '#ec4899';
    ctx.beginPath();
    ctx.arc(scx, scy, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}
