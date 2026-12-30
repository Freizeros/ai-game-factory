export interface TargetEntity {
  x: number;
  y: number;
  width: number;
  height: number;
  archetype: 'road_rage' | 'corporate_boss' | 'annoying_tourist';
  name: string;
  rage: number; // 0 to 100
  maxRage: number;
  squashX: number;
  squashY: number;
  hitAnimTimer: number;
  angerExpression: number;
  speechBubble: string;
  bubbleTimer: number;
}

export function createTarget(archetype: 'road_rage' | 'corporate_boss' | 'annoying_tourist' = 'road_rage'): TargetEntity {
  let name = 'Road-Rage Driver';
  if (archetype === 'corporate_boss') name = 'Arrogant Boss';
  if (archetype === 'annoying_tourist') name = 'Loud Tourist';

  return {
    x: 0,
    y: 0,
    width: 140,
    height: 180,
    archetype,
    name,
    rage: 0,
    maxRage: 100,
    squashX: 1,
    squashY: 1,
    hitAnimTimer: 0,
    angerExpression: 0,
    speechBubble: 'HONK HONK! Move aside!',
    bubbleTimer: 4.0
  };
}

export function updateTarget(target: TargetEntity, dt: number): void {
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
}

export function hitTarget(target: TargetEntity, amount: number): void {
  target.rage = Math.min(target.maxRage, target.rage + amount);
  target.squashX = 1.35;
  target.squashY = 0.7;
  target.hitAnimTimer = 0.3;
}
