import { HOUSE_ROOMS, HIDING_SPOTS, TRAP_TARGET_ITEMS, COLLECTIBLE_SPAWNS, getHouseRect } from './houseMap';

export interface DollhouseRenderState {
  activeHidingSpot?: string;
  triggeredTraps?: Record<string, boolean>;
  collectedScraps?: Record<string, boolean>;
  targetRoom?: string;
}

// Cache for Arena 1 House Asset
let cachedHouseImg: HTMLImageElement | null = null;
let houseImgLoaded = false;
let houseImgAttempted = false;

function getHouseImage(): HTMLImageElement | null {
  if (!houseImgAttempted) {
    houseImgAttempted = true;
    cachedHouseImg = new Image();
    cachedHouseImg.src = './assets/arena-1-house.png';
    cachedHouseImg.onload = () => {
      houseImgLoaded = true;
    };
    cachedHouseImg.onerror = () => {
      houseImgLoaded = false;
    };
  }
  return houseImgLoaded && cachedHouseImg ? cachedHouseImg : null;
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
    // Fallback vector room rendering if asset is still loading
    for (const room of HOUSE_ROOMS) {
      const r = room.rect(house);

      // Wall Background
      ctx.fillStyle = room.wallColor;
      ctx.fillRect(r.x, r.y, r.width, r.height);

      // Wallpaper Pattern (subtle vertical stripes)
      ctx.strokeStyle = 'rgba(255,255,255,0.04)';
      ctx.lineWidth = 2;
      for (let wx = r.x + 20; wx < r.x + r.width; wx += 25) {
        ctx.beginPath();
        ctx.moveTo(wx, r.y);
        ctx.lineTo(wx, r.y + r.height * 0.75);
        ctx.stroke();
      }

      // Floor Base
      ctx.fillStyle = room.floorColor;
      ctx.fillRect(r.x, r.y + r.height * 0.75, r.width, r.height * 0.25);

      // Floor planks
      ctx.strokeStyle = 'rgba(0,0,0,0.2)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(r.x, r.y + r.height * 0.75);
      ctx.lineTo(r.x + r.width, r.y + r.height * 0.75);
      ctx.stroke();
    }
  }

  // Draw sleek glowing interaction wireframes and room accents (replacing chunky grey text boxes)
  for (const room of HOUSE_ROOMS) {
    const r = room.rect(house);
    
    // Subtle room glow border
    ctx.strokeStyle = room.color;
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = 0.4;
    ctx.strokeRect(r.x + 4, r.y + 4, r.width - 8, r.height - 8);
    ctx.globalAlpha = 1.0;

    // Room Label Pill (clean minimal glowing badge)
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.strokeStyle = room.color;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(r.x + 10, r.y + 10, 105, 22, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = room.color;
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(room.name.toUpperCase(), r.x + 16, r.y + 25, 93);
  }

  // Draw connecting staircase between Floor 1 and Floor 2 (Hallway to Living Room)
  const hallRect = HOUSE_ROOMS.find((r) => r.id === 'hallway')?.rect(house);
  const livRect = HOUSE_ROOMS.find((r) => r.id === 'living_room')?.rect(house);
  if (hallRect && livRect) {
    ctx.fillStyle = 'rgba(251, 191, 36, 0.2)';
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.5;
    const stairX = hallRect.x + hallRect.width - 45;
    const stairY = hallRect.y;
    const stairW = 40;
    const stairH = hallRect.height;

    ctx.fillRect(stairX, stairY, stairW, stairH);
    ctx.strokeRect(stairX, stairY, stairW, stairH);

    // Step lines
    for (let sy = stairY + 10; sy < stairY + stairH; sy += 14) {
      ctx.beginPath();
      ctx.moveTo(stairX, sy);
      ctx.lineTo(stairX + stairW, sy);
      ctx.stroke();
    }
  }

  // Render Furniture & Hiding Spots
  for (const spot of HIDING_SPOTS) {
    const room = HOUSE_ROOMS.find((r) => r.id === spot.roomId);
    if (!room) continue;
    const r = room.rect(house);
    const sx = r.x + spot.x;
    const sy = r.y + r.height * 0.75 - spot.height;

    const isInside = state.activeHidingSpot === spot.id;

    ctx.fillStyle = isInside ? 'rgba(34, 197, 94, 0.8)' : 'rgba(71, 85, 105, 0.6)';
    ctx.strokeStyle = isInside ? '#86efac' : '#94a3b8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(sx, sy, spot.width, spot.height, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 9px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(spot.name, sx + spot.width / 2, sy + spot.height / 2 + 3, spot.width - 4);
  }

  // Render Trap Targets
  for (const trap of TRAP_TARGET_ITEMS) {
    const room = HOUSE_ROOMS.find((r) => r.id === trap.roomId);
    if (!room) continue;
    const r = room.rect(house);
    const tx = r.x + trap.x;
    const ty = r.y + r.height * 0.75 - trap.height + trap.y;

    const isTriggered = state.triggeredTraps?.[trap.id];

    ctx.fillStyle = isTriggered ? 'rgba(239, 68, 68, 0.85)' : 'rgba(234, 179, 8, 0.85)';
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(tx, ty, trap.width, trap.height, 6);
    ctx.fill();
    ctx.stroke();

    // Comic glint
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(isTriggered ? '💥' : '⚡', tx + trap.width / 2, ty + trap.height / 2 + 4);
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
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(scx, scy, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 9px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('📄', scx, scy + 3);
  }

  ctx.restore();
}
