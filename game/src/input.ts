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
    const scaleX = canvas.width / (rect.width * window.devicePixelRatio);
    const scaleY = canvas.height / (rect.height * window.devicePixelRatio);
    return {
      x: (clientX - rect.left) * (canvas.width / window.devicePixelRatio) / rect.width,
      y: (clientY - rect.top) * (canvas.height / window.devicePixelRatio) / rect.height
    };
  };

  const onPointerDown = (e: PointerEvent) => {
    const pos = getCanvasCoords(e.clientX, e.clientY);
    input.isDown = true;
    input.justClicked = true;
    input.x = pos.x;
    input.y = pos.y;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const onPointerMove = (e: PointerEvent) => {
    const pos = getCanvasCoords(e.clientX, e.clientY);
    input.x = pos.x;
    input.y = pos.y;
  };

  const onPointerUp = (e: PointerEvent) => {
    input.isDown = false;
    try {
      canvas.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);

  const cleanup = () => {
    canvas.removeEventListener('pointerdown', onPointerDown);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('pointercancel', onPointerUp);
  };

  return { input, cleanup };
}
