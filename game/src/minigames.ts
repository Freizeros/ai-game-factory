import { playSound } from './audio';

export interface BlueprintState {
  scrapsCollected: number;
  totalScraps: number;
  puzzleCompleted: boolean;
  megaPrankUnlocked: boolean;
}

export interface PuzzlePiece {
  id: number;
  currentSlot: number;
  correctSlot: number;
  label: string;
}

export interface SabotageMinigameState {
  active: boolean;
  trapName: string;
  progress: number; // 0 to 1
  duration: number; // 3 to 5s
  timer: number;
  partialProgress: number;
}

export interface MinigameManager {
  blueprint: BlueprintState;
  scrapsWorldPos: Array<{ id: number; x: number; y: number; collected: boolean; roomId: string }>;
  puzzle: {
    active: boolean;
    pieces: PuzzlePiece[];
    selectedPieceId: number | null;
  };
  sabotage: SabotageMinigameState;
}

export function createMinigameManager(): MinigameManager {
  return {
    blueprint: {
      scrapsCollected: 0,
      totalScraps: 3,
      puzzleCompleted: false,
      megaPrankUnlocked: false
    },
    scrapsWorldPos: [
      { id: 1, x: 120, y: 340, collected: false, roomId: 'hallway' },
      { id: 2, x: 300, y: 160, collected: false, roomId: 'kitchen' },
      { id: 3, x: 200, y: 620, collected: false, roomId: 'bathroom' }
    ],
    puzzle: {
      active: false,
      pieces: [
        { id: 0, currentSlot: 2, correctSlot: 0, label: 'MEGA FUSE' },
        { id: 1, currentSlot: 0, correctSlot: 1, label: 'CHILI VALVE' },
        { id: 2, currentSlot: 3, correctSlot: 2, label: 'BOOM WIRE' },
        { id: 3, currentSlot: 1, correctSlot: 3, label: 'HORN RELAY' }
      ],
      selectedPieceId: null
    },
    sabotage: {
      active: false,
      trapName: '',
      progress: 0,
      duration: 4.0,
      timer: 0,
      partialProgress: 0
    }
  };
}

export function updateMinigames(
  manager: MinigameManager,
  dt: number,
  justClicked: boolean,
  mouseX: number,
  mouseY: number,
  width: number,
  height: number,
  onMegaPrankUnlocked?: () => void
): void {
  // 1. Handle Puzzle Overlay if active
  if (manager.puzzle.active) {
    if (justClicked) {
      // 4 slots in a 2x2 grid in center
      const panelW = Math.min(width - 48, 320);
      const panelH = 340;
      const panelX = (width - panelW) / 2;
      const panelY = (height - panelH) / 2;

      // Close / bail button top right of panel
      if (mouseX >= panelX + panelW - 44 && mouseX <= panelX + panelW - 12 &&
          mouseY >= panelY + 12 && mouseY <= panelY + 44) {
        playSound('ping');
        manager.puzzle.active = false;
        return;
      }

      // Check piece clicks (2x2 grid slots)
      const gridX = panelX + (panelW - 240) / 2;
      const gridY = panelY + 100;
      const slotSize = 105;

      for (let slotIdx = 0; slotIdx < 4; slotIdx++) {
        const sCol = slotIdx % 2;
        const sRow = Math.floor(slotIdx / 2);
        const sx = gridX + sCol * (slotSize + 15);
        const sy = gridY + sRow * (slotSize + 15);

        if (mouseX >= sx && mouseX <= sx + slotSize && mouseY >= sy && mouseY <= sy + slotSize) {
          // Find piece in this slot
          const pieceInSlot = manager.puzzle.pieces.find(p => p.currentSlot === slotIdx);
          if (pieceInSlot) {
            if (manager.puzzle.selectedPieceId === null) {
              manager.puzzle.selectedPieceId = pieceInSlot.id;
              playSound('ping');
            } else {
              // Swap slots with selected piece
              const selectedPiece = manager.puzzle.pieces.find(p => p.id === manager.puzzle.selectedPieceId);
              if (selectedPiece) {
                const targetSlot = pieceInSlot.currentSlot;
                pieceInSlot.currentSlot = selectedPiece.currentSlot;
                selectedPiece.currentSlot = targetSlot;
                playSound('tapPrank');
              }
              manager.puzzle.selectedPieceId = null;

              // Check if puzzle is solved
              const solved = manager.puzzle.pieces.every(p => p.currentSlot === p.correctSlot);
              if (solved) {
                playSound('finale');
                manager.puzzle.active = false;
                manager.blueprint.puzzleCompleted = true;
                manager.blueprint.megaPrankUnlocked = true;
                if (onMegaPrankUnlocked) onMegaPrankUnlocked();
              }
            }
          }
        }
      }
    }
    return;
  }

  // 2. Handle Sabotage Minigame Overlay if active
  if (manager.sabotage.active) {
    manager.sabotage.timer += dt;
    manager.sabotage.progress = Math.min(1, manager.sabotage.timer / manager.sabotage.duration);

    if (justClicked) {
      const panelW = Math.min(width - 48, 340);
      const panelH = 260;
      const panelX = (width - panelW) / 2;
      const panelY = (height - panelH) / 2;

      // Bail / Hide button (top right or bottom)
      if (mouseX >= panelX + panelW - 50 && mouseX <= panelX + panelW - 12 &&
          mouseY >= panelY + 12 && mouseY <= panelY + 44) {
        // Bail out, save partial progress
        manager.sabotage.partialProgress = manager.sabotage.progress;
        manager.sabotage.active = false;
        playSound('ping');
        return;
      }

      // Tap to pour / boost progress
      manager.sabotage.timer += 0.35; // tap speeds up sabotage
      playSound('tapPrank');
    }

    // Complete sabotage
    if (manager.sabotage.progress >= 1.0) {
      manager.sabotage.active = false;
      manager.sabotage.partialProgress = 0;
      playSound('finale');
    }
  }
}

export function startSabotageMinigame(manager: MinigameManager, trapName: string): void {
  manager.sabotage.active = true;
  manager.sabotage.trapName = trapName;
  manager.sabotage.duration = 3.5;
  manager.sabotage.timer = manager.sabotage.partialProgress * manager.sabotage.duration;
  manager.sabotage.progress = manager.sabotage.partialProgress;
}

export function renderMinigamesOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  manager: MinigameManager
): void {
  // 1. Render Blueprint HUD Indicator (top left/center)
  ctx.save();
  ctx.font = 'bold 13px sans-serif';
  ctx.fillStyle = '#ffcc00';
  ctx.textAlign = 'left';
  const indicatorText = `Plan: ${manager.blueprint.scrapsCollected}/${manager.blueprint.totalScraps} ${manager.blueprint.megaPrankUnlocked ? '★ MEGA UNLOCKED!' : ''}`;
  ctx.fillText(indicatorText, 16, 76, width - 32);
  ctx.restore();

  // 2. Render Puzzle Overlay (Translucent)
  if (manager.puzzle.active) {
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
    ctx.fillRect(0, 0, width, height);

    const panelW = Math.min(width - 48, 320);
    const panelH = 340;
    const panelX = (width - panelW) / 2;
    const panelY = (height - panelH) / 2;

    // Translucent panel background
    ctx.fillStyle = 'rgba(30, 30, 50, 0.9)';
    ctx.strokeStyle = '#ffcc00';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(panelX, panelY, panelW, panelH, 14);
    ctx.fill();
    ctx.stroke();

    // Title
    ctx.font = 'bold 16px sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText('TORN MEGA-PRANK BLUEPRINT', panelX + panelW / 2, panelY + 32, panelW - 20);

    ctx.font = '12px sans-serif';
    ctx.fillStyle = '#a0a0c0';
    ctx.fillText('Tap pieces to swap & complete plan!', panelX + panelW / 2, panelY + 54, panelW - 20);

    // Close X button
    ctx.fillStyle = '#ff4444';
    ctx.fillRect(panelX + panelW - 44, panelY + 12, 32, 32);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText('X', panelX + panelW - 28, panelY + 33);

    // 2x2 grid
    const gridX = panelX + (panelW - 240) / 2;
    const gridY = panelY + 80;
    const slotSize = 105;

    for (let slotIdx = 0; slotIdx < 4; slotIdx++) {
      const sCol = slotIdx % 2;
      const sRow = Math.floor(slotIdx / 2);
      const sx = gridX + sCol * (slotSize + 15);
      const sy = gridY + sRow * (slotSize + 15);

      const piece = manager.puzzle.pieces.find(p => p.currentSlot === slotIdx);
      const isSelected = piece && manager.puzzle.selectedPieceId === piece.id;

      ctx.fillStyle = isSelected ? 'rgba(255, 204, 0, 0.4)' : 'rgba(50, 50, 80, 0.8)';
      ctx.strokeStyle = isSelected ? '#ffcc00' : '#4a4a70';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(sx, sy, slotSize, slotSize, 8);
      ctx.fill();
      ctx.stroke();

      if (piece) {
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 13px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(piece.label, sx + slotSize / 2, sy + slotSize / 2 + 5, slotSize - 10);
      }
    }

    ctx.restore();
  }

  // 3. Render Sabotage Timing Mini-Game Overlay (Translucent so dollhouse remains visible)
  if (manager.sabotage.active) {
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)'; // Translucent background
    ctx.fillRect(0, 0, width, height);

    const panelW = Math.min(width - 48, 340);
    const panelH = 220;
    const panelX = (width - panelW) / 2;
    const panelY = (height - panelH) / 2;

    ctx.fillStyle = 'rgba(20, 20, 35, 0.85)';
    ctx.strokeStyle = '#ff9900';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(panelX, panelY, panelW, panelH, 12);
    ctx.fill();
    ctx.stroke();

    // Title
    ctx.font = 'bold 15px sans-serif';
    ctx.fillStyle = '#ffcc00';
    ctx.textAlign = 'center';
    ctx.fillText(`ARMING SABOTAGE: ${manager.sabotage.trapName}`, panelX + panelW / 2, panelY + 30, panelW - 20);

    ctx.font = '11px sans-serif';
    ctx.fillStyle = '#cccccc';
    ctx.fillText('Tap repeatedly to pour / Watch for Karen!', panelX + panelW / 2, panelY + 52, panelW - 20);

    // Bail / Hide button
    ctx.fillStyle = '#ff4444';
    ctx.fillRect(panelX + panelW - 52, panelY + 12, 40, 30);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText('HIDE', panelX + panelW - 32, panelY + 31);

    // Progress bar
    const barW = panelW - 40;
    const barH = 28;
    const barX = panelX + 20;
    const barY = panelY + 90;

    ctx.fillStyle = 'rgba(40, 40, 60, 0.9)';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW, barH, 8);
    ctx.fill();
    ctx.stroke();

    const fillW = Math.max(0, barW * manager.sabotage.progress);
    ctx.fillStyle = '#ff9900';
    ctx.beginPath();
    ctx.roundRect(barX, barY, fillW, barH, 8);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText(`${Math.round(manager.sabotage.progress * 100)}%`, barX + barW / 2, barY + 19);

    // Instruction prompt
    ctx.font = '12px sans-serif';
    ctx.fillStyle = '#00ffcc';
    ctx.fillText('💡 Click anywhere to pour faster!', panelX + panelW / 2, panelY + 165, panelW - 20);

    ctx.restore();
  }
}
