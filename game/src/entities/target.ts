import { RoomId, HOUSE_ROOMS, getHouseRect } from '../houseMap';

export type TargetState = 'IDLE_IN_ROOM' | 'THINKING' | 'WALKING_TO_ROOM' | 'INSPECTING' | 'PRANKED' | 'CHASING';

export interface TargetEntity {
  x: number;
  y: number;
  width: number;
  height: number;
  archetype: 'road_rage' | 'corporate_boss' | 'annoying_tourist';
  name: number | string;
  rage: number;
  maxRage: number;
  squashX: number;
  squashY: number;
  hitAnimTimer: number;
  angerExpression: number;
  speechBubble: string;
  bubbleTimer: number;

  // Dollhouse AI fields
  currentRoomId: RoomId;
  targetRoomId: RoomId;
  state: TargetState;
  facing: 'left' | 'right';
  stateTimer: number;
  walkProgress: number;
  walkDuration: number;
  startX: number;
  startY: number;
  destX: number;
  destY: number;
  thoughtIcon: string;
  thoughtRoomName: string;
  visionConeAngle: number; // degrees offset or spread
  alertness: number; // 0 = calm, 50 = suspicious, 100 = chasing
}

const ROOM_SEQUENCE: RoomId[] = ['hallway', 'kitchen', 'living_room', 'bathroom'];

const ROOM_THOUGHTS: Record<RoomId, { icon: string; name: string }> = {
  hallway: { icon: '🚪', name: 'Hallway' },
  kitchen: { icon: '☕', name: 'Kitchen' },
  living_room: { icon: '📺', name: 'Living Room' },
  bathroom: { icon: '🪞', name: 'Bathroom' }
};

export function createTarget(archetype: 'road_rage' | 'corporate_boss' | 'annoying_tourist' = 'road_rage'): TargetEntity {
  let name = 'Karen (Road-Rage)';
  if (archetype === 'corporate_boss') name = 'Corporate Boss';
  if (archetype === 'annoying_tourist') name = 'Loud Tourist';

  return {
    x: 80,
    y: 30,
    width: 60,
    height: 90,
    archetype,
    name,
    rage: 0,
    maxRage: 100,
    squashX: 1,
    squashY: 1,
    hitAnimTimer: 0,
    angerExpression: 0,
    speechBubble: 'Where is everyone?!',
    bubbleTimer: 4.0,

    currentRoomId: 'hallway',
    targetRoomId: 'hallway',
    state: 'IDLE_IN_ROOM',
    facing: 'right',
    stateTimer: 3.0,
    walkProgress: 1,
    walkDuration: 1.0,
    startX: 80,
    startY: 30,
    destX: 80,
    destY: 30,
    thoughtIcon: '☕',
    thoughtRoomName: 'Kitchen',
    visionConeAngle: 0,
    alertness: 0
  };
}

export function updateTarget(target: TargetEntity, dt: number, screenWidth: number, screenHeight: number): void {
  // Spring back squash & stretch
  target.squashX += (1 - target.squashX) * dt * 10;
  target.squashY += (1 - target.squashY) * dt * 10;

  if (target.hitAnimTimer > 0) {
    target.hitAnimTimer -= dt;
  }

  target.bubbleTimer -= dt;
  if (target.bubbleTimer <= 0) {
    const quotes = [
      'My schedule is ruined!',
      'Unbelievable!',
      'Who did that?!',
      'My blood is boiling!',
      'I demand to speak to a manager!',
      'Curses! Foiled again!'
    ];
    target.speechBubble = quotes[Math.floor(Math.random() * quotes.length)];
    target.bubbleTimer = 3.5 + Math.random() * 2.5;
  }

  const house = getHouseRect(screenWidth, screenHeight);

  // Dollhouse Room Navigation AI State Machine
  switch (target.state) {
    case 'IDLE_IN_ROOM':
      target.stateTimer -= dt;
      if (target.stateTimer <= 0) {
        // Pick next room
        const currentIndex = ROOM_SEQUENCE.indexOf(target.currentRoomId);
        const nextIndex = (currentIndex + 1) % ROOM_SEQUENCE.length;
        const nextRoomId = ROOM_SEQUENCE[nextIndex];
        target.targetRoomId = nextRoomId;
        const thought = ROOM_THOUGHTS[nextRoomId];
        target.thoughtIcon = thought.icon;
        target.thoughtRoomName = thought.name;
        target.state = 'THINKING';
        target.stateTimer = 1.5; // pondering thought bubble
      }
      break;

    case 'THINKING':
      target.stateTimer -= dt;
      if (target.stateTimer <= 0) {
        // Start walking to target room
        const currentRoom = HOUSE_ROOMS.find(r => r.id === target.currentRoomId);
        const destRoom = HOUSE_ROOMS.find(r => r.id === target.targetRoomId);
        if (currentRoom && destRoom) {
          const rCurr = currentRoom.rect(house);
          const rDest = destRoom.rect(house);

          target.startX = rCurr.x + target.x;
          target.startY = rCurr.y + rCurr.height * 0.75;
          target.destX = rDest.x + rDest.width * 0.5;
          target.destY = rDest.y + rDest.height * 0.75;

          target.facing = target.destX > target.startX ? 'right' : 'left';
          target.walkProgress = 0;
          target.walkDuration = 1.8;
          target.state = 'WALKING_TO_ROOM';
        } else {
          target.state = 'IDLE_IN_ROOM';
          target.stateTimer = 3.0;
        }
      }
      break;

    case 'WALKING_TO_ROOM':
      target.walkProgress += dt / target.walkDuration;
      if (target.walkProgress >= 1) {
        target.walkProgress = 1;
        target.currentRoomId = target.targetRoomId;
        target.state = 'INSPECTING';
        target.stateTimer = 2.0;
      } else {
        const t = target.walkProgress;
        target.x = target.startX + (target.destX - target.startX) * t;
      }
      break;

    case 'INSPECTING':
      target.stateTimer -= dt;
      if (target.stateTimer <= 0) {
        target.state = 'IDLE_IN_ROOM';
        target.stateTimer = 3.0 + Math.random() * 2.0;
      }
      break;

    case 'PRANKED':
      target.stateTimer -= dt;
      if (target.stateTimer <= 0) {
        target.state = 'IDLE_IN_ROOM';
        target.stateTimer = 2.0;
      }
      break;

    case 'CHASING':
      // Chase player or calm down
      target.alertness = Math.max(0, target.alertness - dt * 10);
      if (target.alertness <= 10) {
        target.state = 'IDLE_IN_ROOM';
        target.stateTimer = 3.0;
      }
      break;
  }
}

export function hitTarget(target: TargetEntity, amount: number): void {
  target.rage = Math.min(target.maxRage, target.rage + amount);
  target.squashX = 1.35;
  target.squashY = 0.7;
  target.hitAnimTimer = 0.3;
  target.state = 'PRANKED';
  target.stateTimer = 1.5;
  target.alertness = 100; // Trigger chase / suspicion
}

export function renderTarget(ctx: CanvasRenderingContext2D, target: TargetEntity, screenWidth: number, screenHeight: number): void {
  const house = getHouseRect(screenWidth, screenHeight);
  const room = HOUSE_ROOMS.find(r => r.id === target.currentRoomId);
  if (!room) return;
  const r = room.rect(house);

  let tx = r.x + target.x;
  if (target.state === 'WALKING_TO_ROOM') {
    // Render interpolated global coordinate if walking across rooms
    tx = target.x;
  }
  const ty = r.y + r.height * 0.75 - target.height / 2;

  ctx.save();
  ctx.translate(tx, ty);
  ctx.scale(target.squashX, target.squashY);

  // 1. Translucent Vision Cone
  ctx.save();
  ctx.fillStyle = target.alertness > 70 ? 'rgba(239, 68, 68, 0.25)' : target.alertness > 30 ? 'rgba(234, 179, 8, 0.25)' : 'rgba(59, 130, 246, 0.2)';
  ctx.strokeStyle = target.alertness > 70 ? '#ef4444' : target.alertness > 30 ? '#eab308' : '#3b82f6';
  ctx.lineWidth = 2;
  ctx.beginPath();
  const coneLength = 200;
  const coneAngle = Math.PI / 5;
  const facingAngle = target.facing === 'right' ? 0 : Math.PI;
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, coneLength, facingAngle - coneAngle, facingAngle + coneAngle);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // 2. Karen Body & Outfit
  ctx.fillStyle = target.archetype === 'corporate_boss' ? '#1e293b' : target.archetype === 'annoying_tourist' ? '#f43f5e' : '#9333ea';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-20, -30, 40, 55, 8);
  ctx.fill();
  ctx.stroke();

  // Head & Hair (Karen Bob)
  ctx.fillStyle = '#fde047';
  ctx.beginPath();
  ctx.arc(0, -45, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Angry Eyes
  ctx.fillStyle = '#000000';
  const eyeDir = target.facing === 'right' ? 4 : -4;
  ctx.fillRect(eyeDir - 4, -48, 4, 3);
  ctx.fillRect(eyeDir + 2, -48, 4, 3);

  // 3. Thought Bubble (during THINKING / WALKING)
  if (target.state === 'THINKING' || target.state === 'WALKING_TO_ROOM') {
    ctx.save();
    ctx.translate(0, -75);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-35, -25, 70, 35, 10);
    ctx.fill();
    ctx.stroke();

    ctx.font = '16px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(target.thoughtIcon, 0, -8);
    ctx.font = 'bold 9px sans-serif';
    ctx.fillStyle = '#1e293b';
    ctx.fillText(target.thoughtRoomName, 0, 10);
    ctx.restore();
  }

  ctx.restore();
}
