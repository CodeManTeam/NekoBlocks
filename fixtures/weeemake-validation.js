let weeResult = 0;
onStart(() => {
 weeLed('19','on'); weeCarLight('3','off'); weeDisplay('18', 7);
 weeBuzzer('262','500'); weeFan('16', 20); weeServo('15', 90);
 weeColor('19','3','#ff0000'); weeRgb('18','2',255,0,0); weeMotor('1',50);
 weeResult = weeDistance('19'); weeResult = weeLight(); weeResult = weeSound();
 weeResult = weeTemperatureHumidity('18','0'); weeResult = weePotentiometer('16');
 weeResult = weeLine('15','1'); weeResult = weeJoystickX('19'); weeResult = weeJoystickY('19');
 if (weeTouch('19')) { weeResult = 1; }
 if (weeInfrared('69')) { weeResult = 2; }
 if (weeMotion('19')) { weeResult = 3; }
});
