// Independent Kitten4 wireframe 3D cube, with pointer drag and inertia.
let 模型 = 1;
let 缩放 = 100;
let 自动旋转 = 1;
let 切换锁 = 0;
let 暂停锁 = 0;
let yaw = 30;
let pitch = -20;
let velocityX = 0;
let velocityY = 0;
let previousX = 0;
let previousY = 0;
let pointerX = 0;
let pointerY = 0;
let dragging = 0;
let px = 0;
let py = 0;
let pz = 0;
let sx = 0;
let sy = 0;
let scale = 0;

function project(x, y, z) {
  px = x * cos(yaw) + z * sin(yaw);
  pz = z * cos(yaw) - x * sin(yaw);
  py = y * cos(pitch) - pz * sin(pitch);
  pz = y * sin(pitch) + pz * cos(pitch);
  scale = 420 / (420 + pz);
  sx = px * scale * 缩放 / 100;
  sy = py * scale * 缩放 / 100;
}
function line(x1, y1, z1, x2, y2, z2) {
  project(x1, y1, z1);
  penUp();
  moveTo(sx, sy);
  penDown();
  project(x2, y2, z2);
  moveTo(sx, sy);
  penUp();
}
// 三角面的法线用于背面剔除和定向光的分级亮度。
let nx = 0; let ny = 0; let nz = 0; let tx = 0; let tz = 0;
let normalLength = 1; let brightness = 0;
function face(ax, ay, az, bx, by, bz, cx, cy, cz) {
  nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay);
  ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
  nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  tx = nx * cos(yaw) + nz * sin(yaw);
  tz = nz * cos(yaw) - nx * sin(yaw);
  nz = ny * sin(pitch) + tz * cos(pitch);
  ny = ny * cos(pitch) - tz * sin(pitch);
  nx = tx;
  if (nz < 0) {
    normalLength = mathUnary('ROOT', nx * nx + ny * ny + nz * nz);
    brightness = (nx * -0.3 + ny * 0.5 - nz * 0.8) / normalLength;
    setPenColor('#355a74');
    if (brightness > 0.1) { setPenColor('#398ba8'); }
    if (brightness > 0.55) { setPenColor('#78e5ed'); }
    line(ax, ay, az, bx, by, bz);
    line(bx, by, bz, cx, cy, cz);
    line(cx, cy, cz, ax, ay, az);
  }
}
onStart(() => {
  disappear();
  penUp();
  setPenSize(3);
  setPenColor('#34b5d1');
  模型 = 1;
  缩放 = 100;
  自动旋转 = 1;
  切换锁 = 0;
  暂停锁 = 0;
  yaw = 30;
  pitch = -20;
  velocityX = 0;
  velocityY = 0;
  dragging = 0;
  forever(() => {
    if (keyPressed('49')) { 模型 = 1; }
    if (keyPressed('50')) { 模型 = 2; }
    if (keyPressed('51')) { 模型 = 3; }
    if (keyPressed('38') && 缩放 < 160) { 缩放 += 2; }
    if (keyPressed('40') && 缩放 > 50) { 缩放 += -2; }
    if (keyPressed('32')) {
      if (equals(暂停锁, 0)) {
        暂停锁 = 1;
        if (equals(自动旋转, 1)) { 自动旋转 = 0; }
        else { 自动旋转 = 1; }
      }
    } else { 暂停锁 = 0; }
    if (keyPressed('82')) { yaw = 30; pitch = -20; velocityX = 0; velocityY = 0; 缩放 = 100; }
    if (mouseDown()) {
      pointerX = mouseX();
      pointerY = mouseY();
      if (equals(dragging, 0)) {
        previousX = pointerX;
        previousY = pointerY;
        velocityX = 0;
        velocityY = 0;
        dragging = 1;
      } else {
        velocityX = (pointerX - previousX) * 0.6;
        velocityY = (pointerY - previousY) * 0.6;
        previousX = pointerX;
        previousY = pointerY;
      }
    } else {
      dragging = 0;
      velocityX = velocityX * 0.94;
      velocityY = velocityY * 0.94;
    }
    if (equals(自动旋转, 1) && equals(dragging, 0)) { yaw += 0.7; }
    yaw += velocityX;
    pitch += velocityY;
    warp(() => {
      clearDrawing();
      if (equals(模型, 1)) {
        face(-75, -75, -75, -75, 75, -75, 75, 75, -75);
        face(-75, -75, -75, 75, 75, -75, 75, -75, -75);
        face(-75, -75, 75, 75, -75, 75, 75, 75, 75);
        face(-75, -75, 75, 75, 75, 75, -75, 75, 75);
        face(-75, -75, -75, 75, -75, -75, 75, -75, 75);
        face(-75, -75, -75, 75, -75, 75, -75, -75, 75);
        face(-75, 75, -75, -75, 75, 75, 75, 75, 75);
        face(-75, 75, -75, 75, 75, 75, 75, 75, -75);
        face(-75, -75, -75, -75, -75, 75, -75, 75, 75);
        face(-75, -75, -75, -75, 75, 75, -75, 75, -75);
        face(75, -75, -75, 75, 75, -75, 75, 75, 75);
        face(75, -75, -75, 75, 75, 75, 75, -75, 75);
      }
      if (equals(模型, 2)) {
        face(0, 110, 0, 0, 0, 90, 90, 0, 0);
        face(0, 110, 0, -90, 0, 0, 0, 0, 90);
        face(0, 110, 0, 0, 0, -90, -90, 0, 0);
        face(0, 110, 0, 90, 0, 0, 0, 0, -90);
        face(0, -110, 0, 90, 0, 0, 0, 0, 90);
        face(0, -110, 0, 0, 0, 90, -90, 0, 0);
        face(0, -110, 0, -90, 0, 0, 0, 0, -90);
        face(0, -110, 0, 0, 0, -90, 90, 0, 0);
      }
      if (equals(模型, 3)) {
        face(-90, -70, -90, 90, -70, -90, 90, -70, 90);
        face(-90, -70, -90, 90, -70, 90, -90, -70, 90);
        face(-90, -70, -90, 0, 110, 0, 90, -70, -90);
        face(90, -70, -90, 0, 110, 0, 90, -70, 90);
        face(90, -70, 90, 0, 110, 0, -90, -70, 90);
        face(-90, -70, 90, 0, 110, 0, -90, -70, -90);
      }
    });
    wait(0.04);
  });
});

