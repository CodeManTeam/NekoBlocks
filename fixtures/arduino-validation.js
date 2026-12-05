onStart(() => {
arduinoSetDigitalPortStatus("0","off");
arduinoSetPwmPortValue("3",12);
if (arduinoIsDigitalPortStatus("0","low")) {}
wait(arduinoGetAnalogPortValue("0"));
arduinoServoMotorAngle("0",12);
arduinoLedLight("0","off");
arduinoLedLightIntensity("3",12);
arduinoDcSingleMotorTurn("0","off");
arduinoDcSingleMotorSpeed("3",12);
arduinoDcBothMotorTurn("3","reverse");
arduinoDcBothMotorSpeed("3",12);
arduinoPwmDoubleMotor("5&7","reverse",12);
arduinoBuzzerSound("0","off");
arduinoSetBuzzerPortValue("3",12);
arduinoShakeSensor("0","off");
arduinoShakeSensorIntensity("3",12);
arduinoSetRelayPortStatus("2","off");
if (arduinoIsGetSound("0")) {}
wait(arduinoGetSoundIntensity("0"));
if (arduinoIsGetLight("0")) {}
wait(arduinoGetLightSensorIntensity("0"));
wait(arduinoGetFireSensorIntensity("0"));
if (arduinoIsSwitchOn("0","off")) {}
if (arduinoIsButtonPressed("0","off")) {}
if (arduinoIsSensorTouched("2","off")) {}
if (arduinoIsLimitSwitchPressed("2","off")) {}
if (arduinoIsSensorLevel("2","tilt")) {}
if (arduinoInfraredSensorSwitch("0")) {}
if (arduinoIsSensorGetLine("0","white")) {}
if (arduinoIsGetSport("0")) {}
if (arduinoIsGetHighTemp("0")) {}
if (arduinoIsGetMagnetic("0")) {}
if (arduinoIsColorPicked("0","0","0","green")) {}
wait(arduinoHcsr04GetDistance("0","0"));
wait(arduinoDht11GetTempHumi("0","humi"));
wait(arduinoGetPressIntensity("0"));
wait(arduinoSoilSensorGetHumi("0"));
wait(arduinoGrayscaleSensorGet("0"));
wait(arduinoGetPotentiometerTurnAngle("0"));
wait(arduinoGetResistanceIntensity("0"));
wait(arduinoJoystickGetXValue("0"));
wait(arduinoJoystickGetYValue("0"));
if (arduinoIsJoystickPressed("0")) {}
});
