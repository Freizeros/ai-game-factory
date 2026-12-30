export function renderButton(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  width: number,
  height: number,
  enabled: boolean,
  isHovered: boolean
): void {
  ctx.save();
  ctx.fillStyle = enabled ? (isHovered ? '#ffcc00' : '#e43f5a') : '#444455';
  ctx.beginPath();
  ctx.roundRect(x - width / 2, y - height / 2, width, height, 8);
  ctx.fill();

  ctx.lineWidth = 2;
  ctx.strokeStyle = enabled ? '#ffffff' : '#666677';
  ctx.stroke();

  ctx.font = 'bold 14px sans-serif';
  ctx.fillStyle = enabled ? '#1a1a2e' : '#888899';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y, width - 12);
  ctx.restore();
}

export function isPointInsideButton(px: number, py: number, x: number, y: number, width: number, height: number): boolean {
  return px >= x - width / 2 && px <= x + width / 2 && py >= y - height / 2 && py <= y + height / 2;
}
