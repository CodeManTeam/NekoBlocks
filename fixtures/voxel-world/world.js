// Perspective voxel scene with a continuously orbiting camera.
let cameraX = 0;
let cameraY = 0;
let yaw = 45;
let pitch = 30;
let yawSin = 0; let yawCos = 0; let pitchSin = 0; let pitchCos = 0;
let drag = 0; let previousX = 0; let previousY = 0;
let pointerX = 0; let pointerY = 0;
let FPS = 0; let frameCount = 0; let frameStart = 0; let elapsed = 0;
let phase = 0;
let bob = 0;
let shadow = 1;
let shadowLock = 0;
let quality = 1;
let qualityLock = 0;
let row = 0;
let col = 0;
let stepX = 1; let stepY = 1; let startX = 0; let startY = 0;
let faceX = 0; let faceY = 0;
let sx = 0;
let sy = 0;
let stripe = 0;
let px = 0; let py = 0; let depth = 0; let factor = 0;
let ax = 0; let ay = 0; let bx2 = 0; let by2 = 0;
let cx = 0; let cy = 0; let dx = 0; let dy = 0;
let t = 0;
let rotatedX = 0; let rotatedZ = 0;
let sideX = 0; let sideY = 0; let surface = 0;
let shadowX = 0; let shadowY = 0;
let Block = 1; let selectedX = 0; let selectedY = 0;
let index = 0; let blockHeight = 0; let blockKind = 0; let layer = 0;
let editLock = 0; let cursorLock = 0;
let zoom = 1.8; let materialIndex = 0;

function stroke(x1, y1, x2, y2) {
  penUp();
  moveTo(x1, y1);
  penDown();
  moveTo(x2, y2);
  penUp();
}

function project(x, y, z) {
  rotatedX = x * yawCos - z * yawSin;
  rotatedZ = x * yawSin + z * yawCos;
  depth = rotatedZ * pitchCos - y * pitchSin;
  factor = 500 / (500 + depth);
  px = rotatedX * factor * zoom + cameraX;
  py = (y * pitchCos + rotatedZ * pitchSin) * factor * zoom + cameraY;
}

function quad() {
  stripe = 0;
  repeat(9, () => {
    t = stripe / 8;
    stroke(ax + (dx - ax) * t, ay + (dy - ay) * t, bx2 + (cx - bx2) * t, by2 + (cy - by2) * t);
    stripe += 1;
  });
}

function block(bx, by, level, kind) {
  sx = bx * 35;
  sy = by * 35;
  if (level > 0 || equals(by, sideY)) {
  project(sx - 17.5, level * 35, sy + faceY); ax = px; ay = py;
  project(sx + 17.5, level * 35, sy + faceY); bx2 = px; by2 = py;
  project(sx + 17.5, (level - 1) * 35, sy + faceY); cx = px; cy = py;
  project(sx - 17.5, (level - 1) * 35, sy + faceY); dx = px; dy = py;
  if (equals(kind, 1)) { setPenColor('#715039'); }
  else { setPenColor('#68717b'); }
  if (equals(kind, 3)) { setPenColor('#705038'); }
  quad();
  }
  if (level > 0 || equals(bx, sideX)) {
  project(sx + faceX, level * 35, sy - 17.5); ax = px; ay = py;
  project(sx + faceX, level * 35, sy + 17.5); bx2 = px; by2 = py;
  project(sx + faceX, (level - 1) * 35, sy + 17.5); cx = px; cy = py;
  project(sx + faceX, (level - 1) * 35, sy - 17.5); dx = px; dy = py;
  if (equals(kind, 1)) { setPenColor('#936947'); }
  else { setPenColor('#89949c'); }
  if (equals(kind, 3)) { setPenColor('#a77a4b'); }
  quad();
  }
  surface = level * 35;
  if (pitchSin < 0) { surface = (level - 1) * 35; }
  project(sx - 17.5, surface, sy - 17.5); ax = px; ay = py;
  project(sx + 17.5, surface, sy - 17.5); bx2 = px; by2 = py;
  project(sx + 17.5, surface, sy + 17.5); cx = px; cy = py;
  project(sx - 17.5, surface, sy + 17.5); dx = px; dy = py;
  if (equals(kind, 1)) { setPenColor('#72ad52'); }
  else { setPenColor('#b7c0c3'); }
  if (equals(kind, 3)) { setPenColor('#c59b66'); }
  if (pitchSin < 0) { setPenColor('#654b39'); }
  quad();
}

function raisedBlocks() {
  layer = 1;
  if (pitchSin < 0) { layer = blockHeight; }
  repeat(blockHeight, () => {
    blockKind = listItem('materials', (index - 1) * 3 + layer);
    block(col, row, layer, blockKind);
    if (pitchSin < 0) { layer += -1; } else { layer += 1; }
  });
}

onStart(() => {
  disappear();
  penUp();
  setPenSize(12);
  cameraX = 0;
  cameraY = 0;
  yaw = 45;
  pitch = 30;
  zoom = 1.8;
  drag = 0;
  phase = 0;
  shadow = 1;
  shadowLock = 0;
  quality = 1;
  qualityLock = 0;
  Block = 1; selectedX = 0; selectedY = 0; editLock = 0; cursorLock = 0;
  clearList('heights'); clearList('materials');
  repeat(25, () => { appendList('heights', 0); });
  repeat(75, () => { appendList('materials', 0); });
  replaceListItem(listRef('heights'), 9, 1);
  replaceListItem(listRef('materials'), 25, 2);
  replaceListItem(listRef('heights'), 12, 1);
  replaceListItem(listRef('materials'), 34, 1);
  FPS = 0; frameCount = 0;
  timerControl('reset'); timerControl('start');
  frameStart = timerValue();
  forever(() => {
    if (keyPressed('37')) { cameraX += 4; }
    if (keyPressed('39')) { cameraX -= 4; }
    if (keyPressed('38')) { cameraY -= 4; }
    if (keyPressed('40')) { cameraY += 4; }
    if (keyPressed('82')) { cameraX = 0; cameraY = 0; yaw = 45; pitch = 30; zoom = 1.8; }
    if (keyPressed('90') && zoom < 2.4) { zoom += 0.03; }
    if (keyPressed('67') && zoom > 0.8) { zoom += -0.03; }
    if (keyPressed('65')) { yaw += -3; }
    if (keyPressed('68')) { yaw += 3; }
    if (keyPressed('87')) { pitch += 2; }
    if (keyPressed('88')) { pitch += -2; }
    if (keyPressed('49')) { Block = 1; }
    if (keyPressed('50')) { Block = 2; }
    if (keyPressed('51')) { Block = 3; }
    if (equals(cursorLock, 0)) {
      if (keyPressed('74') && selectedX > -2) { selectedX += -1; cursorLock = 1; }
      if (keyPressed('76') && selectedX < 2 && equals(cursorLock, 0)) { selectedX += 1; cursorLock = 1; }
      if (keyPressed('73') && selectedY > -2 && equals(cursorLock, 0)) { selectedY += -1; cursorLock = 1; }
      if (keyPressed('75') && selectedY < 2 && equals(cursorLock, 0)) { selectedY += 1; cursorLock = 1; }
    }
    if (!keyPressed('74') && !keyPressed('76') && !keyPressed('73') && !keyPressed('75')) { cursorLock = 0; }
    index = (selectedY + 2) * 5 + selectedX + 3;
    if (equals(editLock, 0)) {
      if (keyPressed('32') && listItem('heights', index) < 3) {
        blockHeight = listItem('heights', index) + 1;
        materialIndex = (index - 1) * 3 + blockHeight;
        replaceListItem(listRef('materials'), materialIndex, Block);
        replaceListItem(listRef('heights'), index, blockHeight);
        editLock = 1;
      }
      if (keyPressed('69') && listItem('heights', index) > 0 && equals(editLock, 0)) {
        replaceListItem(listRef('heights'), index, listItem('heights', index) - 1);
        editLock = 1;
      }
    }
    if (!keyPressed('32') && !keyPressed('69')) { editLock = 0; }
    if (mouseDown()) {
      pointerX = mouseX(); pointerY = mouseY();
      if (equals(drag, 1)) {
        yaw += (pointerX - previousX) * 0.5;
        pitch += (pointerY - previousY) * 0.35;
      }
      previousX = pointerX; previousY = pointerY; drag = 1;
    } else { drag = 0; }
    if (pitch > 360) { pitch += -360; }
    if (pitch < 0) { pitch += 360; }
    if (yaw > 360) { yaw += -360; }
    if (yaw < 0) { yaw += 360; }
    yawSin = sin(yaw); yawCos = cos(yaw);
    pitchSin = sin(pitch); pitchCos = cos(pitch);
    startX = 2; stepX = -1; faceX = -17.5;
    startY = 2; stepY = -1; faceY = -17.5;
    if (yawSin * pitchCos < 0) { startX = -2; stepX = 1; faceX = 17.5; }
    if (yawCos * pitchCos < 0) { startY = -2; stepY = 1; faceY = 17.5; }
    sideX = 0 - startX; sideY = 0 - startY;
    if (keyPressed('83')) {
      if (equals(shadowLock, 0)) {
        shadowLock = 1;
        if (equals(shadow, 1)) { shadow = 0; } else { shadow = 1; }
      }
    } else { shadowLock = 0; }
    if (keyPressed('81')) {
      if (equals(qualityLock, 0)) {
        qualityLock = 1;
        if (equals(quality, 1)) { quality = 0; } else { quality = 1; }
      }
    } else { qualityLock = 0; }
    phase += 4;
    // Smooth sinusoidal motion is nonlinear and continuous at each end.
    bob = (sin(phase) + 1) * 12;
    warp(() => {
      clearDrawing();
      row = startY;
      repeat(5, () => {
        col = startX;
        repeat(5, () => {
            index = (row + 2) * 5 + col + 3;
            blockHeight = listItem('heights', index);
            if (pitchSin < 0) { raisedBlocks(); }
            block(col, row, 0, 1);
            if (pitchSin >= 0) {
              if (equals(col, 0) && equals(row, 0) && equals(shadow, 1)) {
                setPenSize(10);
                setPenColor('#526d48');
                project(-12, 0.2, 0); shadowX = px; shadowY = py;
                project(12, 0.2, 0);
                stroke(shadowX, shadowY, px, py);
                setPenSize(12);
              }
              raisedBlocks();
              if (equals(col, selectedX) && equals(row, selectedY)) {
                setPenColor('#f5e46d'); setPenSize(4);
                project(col * 35 - 12, blockHeight * 35 + 1, row * 35 - 12); shadowX = px; shadowY = py;
                project(col * 35 + 12, blockHeight * 35 + 1, row * 35 - 12); stroke(shadowX, shadowY, px, py);
                project(col * 35 + 12, blockHeight * 35 + 1, row * 35 + 12); shadowX = px; shadowY = py;
                project(col * 35 - 12, blockHeight * 35 + 1, row * 35 + 12); stroke(shadowX, shadowY, px, py);
                project(col * 35 - 12, blockHeight * 35 + 1, row * 35 - 12); shadowX = px; shadowY = py;
                project(col * 35 - 12, blockHeight * 35 + 1, row * 35 + 12); stroke(shadowX, shadowY, px, py);
                project(col * 35 + 12, blockHeight * 35 + 1, row * 35 - 12); shadowX = px; shadowY = py;
                project(col * 35 + 12, blockHeight * 35 + 1, row * 35 + 12); stroke(shadowX, shadowY, px, py);
                setPenSize(12);
              }
            }
          col += stepX;
        });
        row += stepY;
      });
    });
    frameCount += 1;
    elapsed = timerValue() - frameStart;
    if (elapsed >= 1) {
      FPS = frameCount / elapsed;
      frameCount = 0;
      frameStart = timerValue();
    }
    wait(0.01);
  });
});
