// Kitten JavaScript subset: rotating perspective wireframe cube.
let cubeAngle = 0;
let cubeX = 0;
let cubeY = 0;
let cubeZ = 0;
let cubeScreenX = 0;
let cubeScreenY = 0;
let cubeScale = 0;

// Rotate around Y, tilt around X, then project onto the stage.
function projectPoint(x, y, z) {
  cubeX = x * cos(cubeAngle) + z * sin(cubeAngle);
  cubeZ = z * cos(cubeAngle) - x * sin(cubeAngle);
  cubeY = y * cos(25) - cubeZ * sin(25);
  cubeZ = y * sin(25) + cubeZ * cos(25);
  cubeScale = 360 / (360 + cubeZ);
  cubeScreenX = cubeX * cubeScale;
  cubeScreenY = cubeY * cubeScale;
}

function edge(x1, y1, z1, x2, y2, z2) {
  projectPoint(x1, y1, z1);
  penUp();
  moveTo(cubeScreenX, cubeScreenY);
  penDown();
  projectPoint(x2, y2, z2);
  moveTo(cubeScreenX, cubeScreenY);
  penUp();
}

onStart(() => {
  disappear();
  penUp();
  setPenSize(3);
  setPenColor('#19A5C5');
  cubeAngle = 0;
  forever(() => {
    warp(() => {
      clearDrawing();
      // Front and back squares.
      edge(-75, -75, -75, 75, -75, -75);
      edge(75, -75, -75, 75, 75, -75);
      edge(75, 75, -75, -75, 75, -75);
      edge(-75, 75, -75, -75, -75, -75);
      edge(-75, -75, 75, 75, -75, 75);
      edge(75, -75, 75, 75, 75, 75);
      edge(75, 75, 75, -75, 75, 75);
      edge(-75, 75, 75, -75, -75, 75);
      // Join corresponding corners.
      edge(-75, -75, -75, -75, -75, 75);
      edge(75, -75, -75, 75, -75, 75);
      edge(75, 75, -75, 75, 75, 75);
      edge(-75, 75, -75, -75, 75, 75);
    });
    if (mouseDown()) { cubeAngle += -3; }
    else { cubeAngle += 3; }
    if (cubeAngle >= 360) { cubeAngle = 0; }
    if (cubeAngle < 0) { cubeAngle = 357; }
    wait(0.04);
  });
});
