import { RoomId, HOUSE_ROOMS, HIDING_SPOTS, getHouseRect } from './houseMap';

export type Stance = 'sneak' | 'run';

export class PlayerController {
  public currentRoomId: RoomId = 'hallway';
  public targetRoomId: RoomId = 'hallway';
  public x: number = 80;
  public y: number = 30;
  public targetX: number = 80;
  public targetY: number = 30;
  public stance: Stance = 'sneak';
  public isHidden: boolean = false;
  public activeHidingSpotId: string | null = null;
  public isMoving: boolean = false;
  public moveProgress: number = 1;
  public moveDuration: number = 0.8;
  public startX: number = 80;
  public startY: number = 30;

  // Noise rings for running
  private noiseRings: Array<{ x: number; y: number; radius: number; opacity: number }> = [];

  constructor() {
    this.spawnInRoom('hallway');
  }

  public spawnInRoom(roomId: RoomId) {
    this.currentRoomId = roomId;
    this.targetRoomId = roomId;
    const room = HOUSE_ROOMS.find(r => r.id === roomId);
    if (room) {
      this.x = 80;
      this.y = 30;
      this.targetX = this.x;
      this.targetY = this.y;
    }
    this.isHidden = false;
    this.activeHidingSpotId = null;
    this.isMoving = false;
  }

  public toggleStance() {
    this.stance = this.stance === 'sneak' ? 'run' : 'sneak';
  }

  public handleTap(clickX: number, clickY: number, screenWidth: number, screenHeight: number): boolean {
    const house = getHouseRect(screenWidth, screenHeight);

    // 1. Check if clicking a hiding spot in current room
    for (const spot of HIDING_SPOTS) {
      if (spot.roomId !== this.currentRoomId) continue;
      const room = HOUSE_ROOMS.find(r => r.id === spot.roomId);
      if (!room) continue;
      const r = room.rect(house);
      const sx = r.x + spot.x;
      const sy = r.y + r.height * 0.75 - spot.height;

      if (clickX >= sx - 15 && clickX <= sx + spot.width + 15 &&
          clickY >= sy - 15 && clickY <= sy + spot.height + 15) {
        if (this.isHidden) {
          this.isHidden = false;
          this.activeHidingSpotId = null;
        } else {
          this.isHidden = true;
          this.activeHidingSpotId = spot.id;
          this.x = spot.x + spot.width / 2;
          this.y = spot.height * 0.4;
        }
        return true;
      }
    }

    if (this.isHidden) {
      this.isHidden = false;
      this.activeHidingSpotId = null;
    }

    // 2. Check if tapping any room to move there
    for (const room of HOUSE_ROOMS) {
      const r = room.rect(house);
      if (clickX >= r.x && clickX <= r.x + r.width && clickY >= r.y && clickY <= r.y + r.height) {
        if (room.id !== this.currentRoomId) {
          this.startMoveToRoom(room.id, screenWidth, screenHeight);
        } else {
          // Move locally within room floor bounds
          const localX = clickX - r.x;
          this.startX = this.x;
          this.startY = this.y;
          this.targetX = Math.max(25, Math.min(r.width - 25, localX));
          this.targetY = 30; // on floor level
          this.moveProgress = 0;
          this.isMoving = true;
          this.moveDuration = this.stance === 'run' ? 0.35 : 0.7;
        }
        return true;
      }
    }

    return false;
  }

  public startMoveToRoom(destRoomId: RoomId, screenWidth: number, screenHeight: number) {
    if (this.isHidden) {
      this.isHidden = false;
      this.activeHidingSpotId = null;
    }

    const house = getHouseRect(screenWidth, screenHeight);
    const destRoom = HOUSE_ROOMS.find(r => r.id === destRoomId);
    if (!destRoom) return;

    const targetRect = destRoom.rect(house);
    this.startX = this.x;
    this.startY = this.y;
    this.targetX = targetRect.width * 0.5;
    this.targetY = 30;
    this.currentRoomId = destRoomId;
    this.targetRoomId = destRoomId;
    this.moveProgress = 0;
    this.isMoving = true;
    this.moveDuration = this.stance === 'run' ? 0.45 : 0.8;
  }

  public update(dt: number) {
    if (this.isMoving) {
      this.moveProgress += dt / this.moveDuration;
      if (this.moveProgress >= 1) {
        this.moveProgress = 1;
        this.isMoving = false;
        this.x = this.targetX;
        this.y = this.targetY;
      } else {
        const t = this.moveProgress;
        const easeT = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        this.x = this.startX + (this.targetX - this.startX) * easeT;
        this.y = this.startY + (this.targetY - this.startY) * easeT;
      }

      if (this.stance === 'run' && Math.random() < 0.3) {
        this.noiseRings.push({ x: this.x, y: this.y, radius: 10, opacity: 0.8 });
      }
    }

    for (let i = this.noiseRings.length - 1; i >= 0; i--) {
      const ring = this.noiseRings[i];
      ring.radius += dt * 50;
      ring.opacity -= dt * 1.5;
      if (ring.opacity <= 0) {
        this.noiseRings.splice(i, 1);
      }
    }
  }

  public render(ctx: CanvasRenderingContext2D, screenWidth: number, screenHeight: number) {
    const house = getHouseRect(screenWidth, screenHeight);
    const room = HOUSE_ROOMS.find(r => r.id === this.currentRoomId);
    if (!room) return;
    const r = room.rect(house);

    const px = r.x + this.x;
    const py = r.y + r.height * 0.75 - 25 + (this.y - 30);

    ctx.save();

    for (const ring of this.noiseRings) {
      ctx.strokeStyle = `rgba(239, 68, 68, ${ring.opacity})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, py, ring.radius, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (this.isHidden) {
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(px - 5, py - 5, 4, 0, Math.PI * 2);
      ctx.arc(px + 5, py - 5, 4, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.arc(px - 5, py - 5, 1.5, 0, Math.PI * 2);
      ctx.arc(px + 5, py - 5, 1.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = this.stance === 'run' ? '#ef4444' : '#8b5cf6';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;

      ctx.beginPath();
      ctx.roundRect(px - 10, py - 24, 20, 26, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fcd34d';
      ctx.beginPath();
      ctx.arc(px, py - 30, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#000';
      ctx.fillRect(px - 3, py - 33, 2, 2);
      ctx.fillRect(px + 1, py - 33, 2, 2);

      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.beginPath();
      ctx.roundRect(px - 20, py - 48, 40, 14, 4);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 8px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(this.stance === 'run' ? '🏃 RUN' : '🤫 SNEAK', px, py - 38);
    }

    ctx.restore();
  }
}
