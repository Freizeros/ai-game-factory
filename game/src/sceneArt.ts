// Stylized Cartoon Neighborhood Park Background & Stage
// Daytime cartoon sky gradient, sunbeams, puffy clouds, houses, white picket fence, park bench, sidewalk

interface Cloud {
  x: number;
  y: number;
  speed: number;
  scale: number;
}

const clouds: Cloud[] = [
  { x: 50, y: 80, speed: 12, scale: 1.0 },
  { x: 220, y: 50, speed: 8, scale: 1.4 },
  { x: 340, y: 110, speed: 15, scale: 0.8 },
];

export function renderSceneArt(ctx: CanvasRenderingContext2D, width: number, height: number, time: number): void {
  // 1. Daytime Cartoon Sky Gradient
  const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
  skyGrad.addColorStop(0, '#5bc0be'); // bright cartoon sky cyan
  skyGrad.addColorStop(0.4, '#87ceeb'); // sky blue
  skyGrad.addColorStop(0.7, '#e0f4ff'); // pale horizon
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, width, height);

  // 2. Sunbeams / Sun rays in top right
  ctx.save();
  const sunX = width - 60;
  const sunY = 60;
  const sunGrad = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 120);
  sunGrad.addColorStop(0, 'rgba(255, 255, 220, 0.8)');
  sunGrad.addColorStop(0.5, 'rgba(255, 230, 100, 0.3)');
  sunGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = sunGrad;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 120, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 3. Slowly drifting puffy clouds
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  for (const c of clouds) {
    c.x += c.speed * 0.016;
    if (c.x > width + 80) c.x = -80;
    drawPuffyCloud(ctx, c.x, c.y, c.scale);
  }

  // 4. Stylized Neighborhood Backdrop (Colorful houses & shopfronts)
  const horizonY = height * 0.42;

  // Far hill / green park slope
  ctx.fillStyle = '#68bb59';
  ctx.beginPath();
  ctx.moveTo(0, horizonY);
  ctx.quadraticCurveTo(width * 0.3, horizonY - 25, width * 0.7, horizonY - 10);
  ctx.quadraticCurveTo(width * 0.9, horizonY - 5, width, horizonY);
  ctx.lineTo(width, horizonY + 60);
  ctx.lineTo(0, horizonY + 60);
  ctx.closePath();
  ctx.fill();

  // House 1 (Pink cartoon cottage)
  ctx.fillStyle = '#ff9999';
  ctx.fillRect(20, horizonY - 70, 90, 80);
  ctx.fillStyle = '#cc4444'; // roof
  ctx.beginPath();
  ctx.moveTo(15, horizonY - 70);
  ctx.lineTo(65, horizonY - 115);
  ctx.lineTo(115, horizonY - 70);
  ctx.closePath();
  ctx.fill();
  // Window 1
  ctx.fillStyle = '#ffee99';
  ctx.fillRect(35, horizonY - 55, 22, 25);
  ctx.strokeRect(35, horizonY - 55, 22, 25);

  // House 2 (Yellow sunny shop)
  ctx.fillStyle = '#ffe66d';
  ctx.fillRect(width - 130, horizonY - 85, 110, 95);
  ctx.fillStyle = '#ff6b6b'; // red striped roof
  ctx.beginPath();
  ctx.moveTo(width - 140, horizonY - 85);
  ctx.lineTo(width - 75, horizonY - 130);
  ctx.lineTo(width - 20, horizonY - 85);
  ctx.closePath();
  ctx.fill();
  // Awning
  ctx.fillStyle = '#ff3366';
  ctx.fillRect(width - 135, horizonY - 45, 120, 16);

  // 5. White Picket Fence & Bushes / Trees
  ctx.fillStyle = '#ffffff';
  const fenceY = horizonY + 10;
  for (let fx = 15; fx < width - 15; fx += 28) {
    ctx.fillRect(fx, fenceY - 25, 14, 35);
    ctx.beginPath();
    ctx.moveTo(fx, fenceY - 25);
    ctx.lineTo(fx + 7, fenceY - 38);
    ctx.lineTo(fx + 14, fenceY - 25);
    ctx.closePath();
    ctx.fill();
  }
  // Horizontal fence rails
  ctx.fillRect(0, fenceY - 18, width, 5);
  ctx.fillRect(0, fenceY - 8, width, 5);

  // Fluffy bushes
  ctx.fillStyle = '#2e8b57';
  drawBush(ctx, 45, horizonY + 15, 30);
  drawBush(ctx, width - 60, horizonY + 18, 35);
  drawBush(ctx, width * 0.5, horizonY + 12, 25);

  // 6. Sidewalk / Park Ground Stage with Perspective Lines
  const stageTopY = horizonY + 30;
  const stageGrad = ctx.createLinearGradient(0, stageTopY, 0, height);
  stageGrad.addColorStop(0, '#dcdcdc'); // light gray concrete sidewalk
  stageGrad.addColorStop(0.3, '#c0c0c0');
  stageGrad.addColorStop(1, '#8a8a8a');
  ctx.fillStyle = stageGrad;
  ctx.fillRect(0, stageTopY, width, height - stageTopY);

  // Sidewalk tile lines (perspective)
  ctx.strokeStyle = 'rgba(100, 100, 100, 0.4)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let sx = 40; sx < width; sx += 70) {
    ctx.moveTo(sx, stageTopY);
    ctx.lineTo((sx - width / 2) * 2.2 + width / 2, height);
  }
  ctx.stroke();

  // Park Bench on left
  ctx.fillStyle = '#8b4513';
  ctx.fillRect(30, stageTopY + 25, 55, 12);
  ctx.fillRect(35, stageTopY + 12, 45, 15);
  ctx.fillRect(35, stageTopY + 37, 6, 22);
  ctx.fillRect(74, stageTopY + 37, 6, 22);

  // Fire Hydrant on right
  ctx.fillStyle = '#e43f5a';
  const hyX = width - 50;
  const hyY = stageTopY + 35;
  ctx.fillRect(hyX - 8, hyY, 16, 28);
  ctx.beginPath();
  ctx.arc(hyX, hyY, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(hyX - 14, hyY + 6, 28, 6);

  // 7. Grounded shadow beneath target character (placed near center stage)
  ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.beginPath();
  ctx.ellipse(width / 2, stageTopY + 55, 75, 18, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawPuffyCloud(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.beginPath();
  ctx.arc(0, 0, 22, 0, Math.PI * 2);
  ctx.arc(18, -8, 16, 0, Math.PI * 2);
  ctx.arc(36, 0, 20, 0, Math.PI * 2);
  ctx.arc(18, 10, 18, 0, Math.PI * 2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawBush(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number): void {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.arc(x - radius * 0.6, y + radius * 0.3, radius * 0.7, 0, Math.PI * 2);
  ctx.arc(x + radius * 0.6, y + radius * 0.3, radius * 0.7, 0, Math.PI * 2);
  ctx.closePath();
  ctx.fill();
}
