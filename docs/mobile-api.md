# 移动设备和手柄积木

`mobileSlope('mobile_1' | 'mobile_2', 'x' | 'y' | 'z')`、`mobileRocker('mobile_1' | 'mobile_2', 'x' | 'y')` 读取手柄数据；`vibrateMobile(手柄)` 让对应手柄振动。`vibrateTimes(次数)` 和 `vibrateDuration(时间)` 使用设备振动积木。

事件：`onMobileSlide(手柄, 方向, () => {})`、`onMobileSlope(手柄, 方向, () => {})`、`onMobileButton(手柄, 事件, 按键, () => {})`、`onMobileShake(手柄, () => {})`、`onDeviceShake(() => {})`、`onDeviceTilt(方向, () => {})`。方向为 `up/down/left/right`，按键为 `A/B/X/Y`，按键事件为 `click/keydown/keyup`。

选项来自本机编辑器定义，编译与反编译已进行结构测试。`fixtures/mobile-validation.js` 对应生成的 `output/mobile-validation.bcm4` 已在本机编辑器中确认上述 11 种积木显示及连接。控制器连接、传感器、振动、设备事件和异步读取的实际运行行为尚未验证。
