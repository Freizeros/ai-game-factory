export interface InputState {
  isDown: boolean;
  x: number;
  y: number;
  justClicked: boolean;
}

export function createInputHandler(canvas: HTMLCanvasElement): { input: InputState; cleanup: () => void } {
  const input: InputState = {
    isDown: false,
    x: 0,
    y: 0,
    justClicked: false
  };

  const getCanvasCoords = (clientX: number, clientY: number) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY
    };
  };

  const onMouseDown = (e: MouseEvent) => {
    const pos = getCanvasCoords(e.clientX, e.clientY);
    input.isDown = true;
    input.justClicked = true;
    input.x = pos.x;
    input.y = pos.y;
  };

  const onMouseMove = (e: MouseEvent) => {
    const pos = getCanvasCoords(e.clientX, e.clientY);
    input.x = pos.x;
    input.y = pos.y;
  };

  const onMouseUp = () => {
    input.isDown = false;
  };

  const onTouchStart = (e: TouchEvent) => {
    if (e.touches.length > 0) {
      const pos = getCanvasCoords(e.touches[0].clientX, e.touches[0].clientY);
      input.isDown = true;
      input.justClicked = true;
      input.x = pos.x;
      input.y = pos.y;
    }
  };

  const onTouchMove = (e: TouchEvent) => {
    if (e.touches.length > 0) {
      const pos = getCanvasCoords(e.touches[0].clientX, e.touches[0].clientY);
      input.x = pos.x;
      input.y = pos.y;
    }
  };

  const onTouchEnd = () => {
    input.isDown = false;
  };

  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mouseup', onMouseUp);
  canvas.addEventListener('touchstart', onTouchStart, { passive: true });
  window.addEventListener('touchmove', onTouchMove, { passive: true });
  window.addEventListener('touchend', onTouchEnd);

  const cleanup = () => {
    canvas.removeEventListener('mousedown', onMouseDown);
    window.removeEventListener('mousemove', onMouseMove);
    window.removeEventListener('mouseup', onMouseUp);
    canvas.removeEventListener('touchstart', onTouchStart);
    window.removeEventListener('touchmove', onTouchMove);
    window.removeEventListener('touchend', onTouchEnd);
  };

  return { input, cleanup };
}
