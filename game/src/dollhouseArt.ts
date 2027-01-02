import { HOUSE_ROOMS, HIDING_SPOTS, TRAP_TARGET_ITEMS, COLLECTIBLE_SPAWNS, getHouseRect } from './houseMap';

export interface DollhouseRenderState {
  activeHidingSpot?: string;
  triggeredTraps?: Record<string, boolean>;
  collectedScraps?: Record<string, boolean>;
  targetRoom?: string;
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

  // Roof & Outer Shell Frame
  ctx.fillStyle = '#0f172a';
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(house.x - 6, house.y - 18, house.width + 12, house.height + 24, 12);
  ctx.fill();
  ctx.stroke();

  // Roof Gable (Triangle on top)
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.moveTo(house.x - 10, house.y - 18);
  ctx.lineTo(house.x + house.width / 2, house.y - 45);
  ctx.lineTo(house.x + house.width + 10, house.y - 18);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('🏡 KAREN\'S HOUSE (ARENA 1)', house.x + house.width / 2, house.y - 26, house.width);

  // If real image asset is loaded, render it cleanly across the house arena
  if (houseImg) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(house.x, house.y, house.width, house.height, 8);
    ctx.clip();
    ctx.drawImage(houseImg, house.x, house.y, house.width, house.height);
    ctx.restore();
  } else {
    // Clean fallback background while image loads
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.roundRect(house.x, house.y, house.width, house.height, 8);
    ctx.fill();
  }

  // Render Furniture & Hiding Spots
  for (const spot of HIDING_SPOTS) {
    const room = HOUSE_ROOMS.find((r) => r.id === spot.roomId);
    if (!room) continue;
    const r = room.rect(house);
    const sx = r.x + spot.x;
    const sy = r.y + r.height * 0.75 - spot.height;

    const isInside = state.activeHidingSpot === spot.id;

    ctx.fillStyle = isInside ? 'rgba(34, 197, 94, 0.8)' : 'rgba(71, 85, 105, 0.4)';
    ctx.strokeStyle = isInside ? '#86efac' : 'rgba(255,255,255,0.3)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(sx, sy, spot.width, spot.height, 6);
    ctx.fill();
    ctx.stroke();
  }

  // Render Trap Targets
  for (const trap of TRAP_TARGET_ITEMS) {
    const room = HOUSE_ROOMS.find((r) => r.id === trap.roomId);
    if (!room) continue;
    const r = room.rect(house);
    const tx = r.x + trap.x;
    const ty = r.y + r.height * 0.75 - trap.height + trap.y;

    const isTriggered = state.triggeredTraps?.[trap.id];

    ctx.fillStyle = isTriggered ? 'rgba(239, 68, 68, 0.85)' : 'rgba(234, 179, 8, 0.75)';
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(tx, ty, trap.width, trap.height, 6);
    ctx.fill();
    ctx.stroke();

    // Comic glint
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 9px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(isTriggered ? '💥' : '⚡', tx + trap.width / 2, ty + trap.height / 2 + 3);
  }

  // Render Collectible Scraps
  for (const scrap of COLLECTIBLE_SPAWNS) {
    if (state.collectedScraps?.[scrap.id]) continue;
    const room = HOUSE_ROOMS.find((r) => r.id === scrap.roomId);
    if (!room) continue;
    const r = room.rect(house);
    const scx = r.x + scrap.x;
    const scy = r.y + r.height * 0.75 - 15 + scrap.y;

    ctx.fillStyle = '#ec4899';
    ctx.strokeStyle = '#fbcfe8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(scx, scy, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 8px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('📄', scx, scy + 3);
  }

  ctx.restore();
}
