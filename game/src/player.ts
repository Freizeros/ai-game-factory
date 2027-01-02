import { RoomId, HOUSE_ROOMS, HIDING_SPOTS, getHouseRect } from './houseMap';

export type Stance = 'sneak' | 'run';

let pranksterImg: HTMLImageElement | null = null;
function getPranksterImg(): HTMLImageElement | null {
  if (!pranksterImg) {
    pranksterImg = new Image();
    pranksterImg.src = './assets/prankster.png';
  }
  return pranksterImg.complete ? pranksterImg : null;
}

export class PlayerController {
  public currentRoomId: RoomId = 'hallway';
  public x: number = 80;
  public y: number = 30;
  public targetX: number = 80;
  public stance: Stance = 'sneak';
  public isHidden: boolean = false;
  public activeHidingSpotId: string | null = null;
  public isMoving: boolean = false;
  public moveProgress: number = 1;
  public moveDuration: number = 0.8;
  public startX: number = 80;
  private noiseRings: Array<{ x: number; y: number; radius: number; opacity: number }> = [];

  public update(dt: number) {
    if (this.isMoving) {
      this.moveProgress += dt / this.moveDuration;
      if (this.moveProgress >= 1) {
        this.moveProgress = 1;
        this.isMoving = false;
        this.x = this.targetX;
      } else {
        const t = this.moveProgress;
        const easeT = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        this.x = this.startX + (this.targetX - this.startX) * easeT;
      }
    }
  }

  public render(ctx: CanvasRenderingContext2D, screenWidth: number, screenHeight: number) {
    const house = getHouseRect(screenWidth, screenHeight);
    const room = HOUSE_ROOMS.find(r => r.id === this.currentRoomId);
    if (!room) return;
    const r = room.rect(house);
    const px = r.x + this.x;
    const py = r.y + r.height * 0.75 - 25;
    const img = getPranksterImg();
    const facingRight = this.targetX >= this.x;

    ctx.save();
    if (img && img.complete) {
      ctx.translate(px, py);
      if (!facingRight) ctx.scale(-1, 1);
      ctx.drawImage(img, -20, -40, 40, 40);
    } else {
      ctx.fillStyle = '#8b5cf6';
      ctx.fillRect(px - 10, py - 30, 20, 30);
    }
    ctx.restore();
  }

  public handleTap(clickX: number, clickY: number, screenWidth: number, screenHeight: number): boolean {
    const house = getHouseRect(screenWidth, screenHeight);
    for (const room of HOUSE_ROOMS) {
      const r = room.rect(house);
      if (clickX >= r.x && clickX <= r.x + r.width && clickY >= r.y && clickY <= r.y + r.height) {
        this.startX = this.x;
        this.targetX = clickX - r.x;
        this.isMoving = true;
        this.moveProgress = 0;
        return true;
      }
    }
    return false;
  }

  public toggleStance() { this.stance = this.stance === 'sneak' ? 'run' : 'sneak'; }
}
