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
    // Clean stylized fallback if image asset is loading
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(house.x, house.y, house.width, house.height, 12);
    ctx.fill();
    ctx.stroke();

    // Floor divider lines
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(house.x, house.y + house.height * 0.5);
    ctx.lineTo(house.x + house.width, house.y + house.height * 0.5);
    ctx.moveTo(house.x + house.width * 0.5, house.y);
    ctx.lineTo(house.x + house.width * 0.5, house.y + house.height);
    ctx.stroke();
  }

  // Draw armed/triggered indicators without ugly grey boxes
  for (const spot of HIDING_SPOTS) {
    const room = HOUSE_ROOMS.find((r) => r.id === spot.roomId);
    if (!room) continue;
    const r = room.rect(house);
    const sx = r.x + spot.x;
    const sy = r.y + r.height * 0.75 - spot.height;
    const isInside = state.activeHidingSpot === spot.id;
    if (isInside) {
      ctx.fillStyle = 'rgba(34, 197, 94, 0.25)';
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(sx, sy, spot.width, spot.height, 6);
      ctx.fill();
      ctx.stroke();
    }
  }

  for (const trap of TRAP_TARGET_ITEMS) {
    const room = HOUSE_ROOMS.find((r) => r.id === trap.roomId);
    if (!room) continue;
    const r = room.rect(house);
    const tx = r.x + trap.x;
    const ty = r.y + r.height * 0.75 - trap.height + trap.y;
    const isTriggered = state.triggeredTraps?.[trap.id];
    if (isTriggered) {
      ctx.fillStyle = 'rgba(239, 68, 68, 0.35)';
      ctx.beginPath();
      ctx.roundRect(tx, ty, trap.width, trap.height, 6);
      ctx.fill();
    }
  }

  for (const scrap of COLLECTIBLE_SPAWNS) {
    if (state.collectedScraps?.[scrap.id]) continue;
    const room = HOUSE_ROOMS.find((r) => r.id === scrap.roomId);
    if (!room) continue;
    const r = room.rect(house);
    const scx = r.x + scrap.x;
    const scy = r.y + r.height * 0.75 - 15 + scrap.y;
    ctx.fillStyle = '#ec4899';
    ctx.strokeStyle = '#fbcfe8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(scx, scy, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}
