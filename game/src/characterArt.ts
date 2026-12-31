// Expressive Cartoon Character Art & Rage Animations for Karma World Pranks
// Handles detailed cartoon proportions, outline, hair, eyes, eyebrows, outfits, and progressive rage stages (0-100%).

import { TargetEntity } from './entities/target';

export function renderCharacter(ctx: CanvasRenderingContext2D, target: TargetEntity, time: number): void {
  ctx.save();
  ctx.translate(target.x, target.y);
  ctx.scale(target.squashX, target.squashY);

  const ragePercent = Math.min(100, Math.max(0, target.rage));

  // 1. Subtle Idle Breathing Bob
  const breathOffset = Math.sin(time * 4) * 3;
  ctx.translate(0, breathOffset);

  // 2. Drop Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(0, target.height / 2 + 5, target.width * 0.45, 14, 0, 0, Math.PI * 2);
  ctx.fill();

  // 3. Rage Stage Determination (0-30% Calm, 30-65% Annoyed, 65-90% Furious, >90% Boiling Over)
  const isAnnoyed = ragePercent >= 30 && ragePercent < 65;
  const isFurious = ragePercent >= 65 && ragePercent < 90;
  const isBoiling = ragePercent >= 90;

  // Shaking offset for furious / boiling stages
  let shakeX = 0;
  let shakeY = 0;
  if (isFurious) {
    shakeX = (Math.random() - 0.5) * 3;
    shakeY = (Math.random() - 0.5) * 3;
  } else if (isBoiling) {
    shakeX = (Math.random() - 0.5) * 6;
    shakeY = (Math.random() - 0.5) * 6;
  }
  ctx.translate(shakeX, shakeY);

  // Face / Skin Color (Blushing red face as rage increases)
  let rSkin = 255;
  let gSkin = 219;
  let bSkin = 172;
  if (isAnnoyed) {
    rSkin = 255;
    gSkin = 195;
    bSkin = 150;
  } else if (isFurious || isBoiling) {
    rSkin = 255;
    gSkin = 130;
    bSkin = 130;
  }
  const skinColor = `rgb(${rSkin}, ${gSkin}, ${bSkin})`;

  // Outfit / Torso (Shirt collar & tie or cardigan depending on archetype)
  let shirtColor = '#e28743';
  if (target.archetype === 'corporate_boss') shirtColor = '#3b82f6';
  if (target.archetype === 'annoying_tourist') shirtColor = '#10b981';

  // Arms & Legs with swinging animation
  const armSwing = Math.sin(time * 6) * 12;
  
  // Legs / Shoes
  ctx.fillStyle = '#1a1a2e';
  ctx.fillRect(-22, target.height / 2 - 25, 14, 30);
  ctx.fillRect(8, target.height / 2 - 25, 14, 30);

  // Shoes
  ctx.fillStyle = '#111';
  ctx.beginPath();
  ctx.roundRect(-28, target.height / 2 + 2, 22, 12, 6);
  ctx.roundRect(6, target.height / 2 + 2, 22, 12, 6);
  ctx.fill();

  // Left Arm
  ctx.save();
  ctx.translate(-target.width / 2 + 10, -10);
  ctx.rotate((isFurious || isBoiling ? -45 : -15 + armSwing) * (Math.PI / 180));
  ctx.fillStyle = shirtColor;
  ctx.beginPath();
  ctx.roundRect(-12, 0, 20, 50, 10);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#1a1a2e';
  ctx.stroke();
  // Hand / Fist
  ctx.fillStyle = skinColor;
  ctx.beginPath();
  ctx.arc(-2, 52, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Right Arm
  ctx.save();
  ctx.translate(target.width / 2 - 10, -10);
  ctx.rotate((isFurious || isBoiling ? 45 : 15 - armSwing) * (Math.PI / 180));
  ctx.fillStyle = shirtColor;
  ctx.beginPath();
  ctx.roundRect(-8, 0, 20, 50, 10);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#1a1a2e';
  ctx.stroke();
  // Hand / Fist
  ctx.fillStyle = skinColor;
  ctx.beginPath();
  ctx.arc(2, 52, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Torso Body
  ctx.fillStyle = shirtColor;
  ctx.beginPath();
  ctx.roundRect(-target.width / 2 + 16, -target.height / 2 + 45, target.width - 32, target.height - 70, 16);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#1a1a2e';
  ctx.stroke();

  // Collar and Tie / Cardigan Buttons
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(-15, -target.height / 2 + 45);
  ctx.lineTo(0, -target.height / 2 + 62);
  ctx.lineTo(15, -target.height / 2 + 45);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (target.archetype === 'corporate_boss') {
    ctx.fillStyle = '#ef4444'; // Red tie
    ctx.beginPath();
    ctx.moveTo(-4, -target.height / 2 + 58);
    ctx.lineTo(4, -target.height / 2 + 58);
    ctx.lineTo(2, -target.height / 2 + 95);
    ctx.lineTo(0, -target.height / 2 + 102);
    ctx.lineTo(-2, -target.height / 2 + 95);
    ctx.closePath();
    ctx.fill();
  }

  // Head Circle
  const headCenterY = -target.height / 2 + 20;
  ctx.fillStyle = skinColor;
  ctx.beginPath();
  ctx.arc(0, headCenterY, 52, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#1a1a2e';
  ctx.stroke();

  // Styled Cartoon Hair
  ctx.fillStyle = target.archetype === 'corporate_boss' ? '#333333' : target.archetype === 'annoying_tourist' ? '#d97706' : '#b45309';
  ctx.beginPath();
  ctx.arc(0, headCenterY - 22, 48, Math.PI, Math.PI * 2);
  ctx.lineTo(40, headCenterY - 35);
  ctx.lineTo(20, headCenterY - 48);
  ctx.lineTo(0, headCenterY - 42);
  ctx.lineTo(-20, headCenterY - 48);
  ctx.lineTo(-40, headCenterY - 35);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Expressive Eyes & Pupils
  const eyeY = headCenterY - 2;
  // Left eye
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(-18, eyeY, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = isFurious || isBoiling ? '#ef4444' : '#1a1a2e';
  ctx.beginPath();
  ctx.arc(-18 + (isFurious ? 2 : 0), eyeY, isFurious || isBoiling ? 7 : 5, 0, Math.PI * 2);
  ctx.fill();

  // Right eye
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(18, eyeY, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = isFurious || isBoiling ? '#ef4444' : '#1a1a2e';
  ctx.beginPath();
  ctx.arc(18 + (isFurious ? -2 : 0), eyeY, isFurious || isBoiling ? 7 : 5, 0, Math.PI * 2);
  ctx.fill();

  // Dynamic Eyebrows (Slanted down based on rage)
  ctx.strokeStyle = '#1a1a2e';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (ragePercent < 30) {
    // Calm slight curve
    ctx.moveTo(-30, eyeY - 18);
    ctx.quadraticCurveTo(-18, eyeY - 22, -6, eyeY - 18);
    ctx.moveTo(6, eyeY - 18);
    ctx.quadraticCurveTo(18, eyeY - 22, 30, eyeY - 18);
  } else if (isAnnoyed) {
    // Annoyed angled brows + twitching brow
    const twitch = Math.sin(time * 25) * 2;
    ctx.moveTo(-32, eyeY - 14 + twitch);
    ctx.lineTo(-6, eyeY - 22);
    ctx.moveTo(32, eyeY - 14);
    ctx.lineTo(6, eyeY - 22);
  } else {
    // Furious steep angry V-shape
    ctx.moveTo(-34, eyeY - 10);
    ctx.lineTo(-4, eyeY - 26);
    ctx.moveTo(34, eyeY - 10);
    ctx.lineTo(4, eyeY - 26);
  }
  ctx.stroke();

  // Sweat Drops for Annoyed Stage (30-65%)
  if (isAnnoyed) {
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(-42, headCenterY - 10, 6, 0, Math.PI * 2);
    ctx.lineTo(-42, headCenterY - 22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Animated Mouth (Open shouting / gritting teeth as rage grows)
  ctx.strokeStyle = '#1a1a2e';
  ctx.lineWidth = 4;
  ctx.fillStyle = isFurious || isBoiling ? '#7f1d1d' : '#1a1a2e';
  ctx.beginPath();
  if (ragePercent < 30) {
    // Frown / neutral
    ctx.arc(0, headCenterY + 24, 12, Math.PI, 0, false);
  } else if (isAnnoyed) {
    // Gritted teeth line
    ctx.rect(-16, headCenterY + 20, 32, 10);
    ctx.fill();
    ctx.stroke();
  } else {
    // Wide open screaming mouth
    ctx.ellipse(0, headCenterY + 25, 16, 20, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Tongue
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.ellipse(0, headCenterY + 32, 10, 8, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Boiling Over Cartoon Steam Puffs from Ears (>90%)
  if (isBoiling) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    const steamFloat1 = Math.sin(time * 12) * 8;
    const steamFloat2 = Math.cos(time * 10) * 8;

    // Left ear steam
    ctx.beginPath();
    ctx.arc(-55 + steamFloat1, headCenterY - 40 + steamFloat1, 14, 0, Math.PI * 2);
    ctx.arc(-42 + steamFloat1, headCenterY - 55 + steamFloat1, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Right ear steam
    ctx.beginPath();
    ctx.arc(55 + steamFloat2, headCenterY - 40 - steamFloat2, 14, 0, Math.PI * 2);
    ctx.arc(42 + steamFloat2, headCenterY - 55 - steamFloat2, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}
