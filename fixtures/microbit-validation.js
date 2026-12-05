onMicrobitButton("down", "A", () => {
  microbitDisplayText("Hello");
  microbitSetBrightness(100);
  microbitSetPixel(1, 2, 255);
  microbitTurnOffPixel(1, 2);
  microbitClear();
  if (microbitButton("up", "B") && microbitInclined("LEFT") && microbitPinLevel("0", "false")) {
    microbitSetBrightness(microbitInclineAngle("RIGHT") + microbitAcceleration("x") + microbitLight() + microbitTemperature() + microbitCompassHeading() + microbitCompassField("i"));
  }
});
onMicrobitIncline("RIGHT", () => {});
onMicrobitGesture("SHAKE", () => {});
