let mobileResult = 0;
onStart(() => {
  mobileResult = mobileSlope('mobile_1', 'z');
  mobileResult = mobileRocker('mobile_2', 'x');
  vibrateMobile('mobile_1');
  vibrateTimes(2);
  vibrateDuration(1);
});
onMobileSlide('mobile_1', 'left', () => { mobileResult = 1; });
onMobileSlope('mobile_2', 'up', () => { mobileResult = 2; });
onMobileButton('mobile_1', 'keyup', 'A', () => { mobileResult = 3; });
onMobileShake('mobile_2', () => { mobileResult = 4; });
onDeviceShake(() => { mobileResult = 5; });
onDeviceTilt('right', () => { mobileResult = 6; });
