// Independent Kitten4 wireframe 3D cube, with pointer drag and inertia.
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
  sx = px * scale;
  sy = py * scale;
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
onStart(() => {
  disappear();
  penUp();
  setPenSize(3);
  setPenColor('#34b5d1');
  yaw = 30;
  pitch = -20;
  velocityX = 0;
  velocityY = 0;
  dragging = 0;
  forever(() => {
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
    yaw += velocityX;
    pitch += velocityY;
    warp(() => {
      clearDrawing();
      line(-75,-75,-75, 75,-75,-75);
      line(75,-75,-75, 75,75,-75);
      line(75,75,-75, -75,75,-75);
      line(-75,75,-75, -75,-75,-75);
      line(-75,-75,75, 75,-75,75);
      line(75,-75,75, 75,75,75);
      line(75,75,75, -75,75,75);
      line(-75,75,75, -75,-75,75);
      line(-75,-75,-75, -75,-75,75);
      line(75,-75,-75, 75,-75,75);
      line(75,75,-75, 75,75,75);
      line(-75,75,-75, -75,75,75);
    });
    wait(0.04);
  });
});
