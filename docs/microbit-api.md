# micro:bit 积木盒

转换支持编辑器硬件扩展中的 19 种积木，涵盖按键/倾斜/操作事件，预设和自定义点阵、文本和灯光，按键、倾斜、加速度、光线、温度、指南针和引脚状态。事件调用的最后一个参数为无参数回调；字段参数按下列顺序传入，必须是字符串字面量。

- `onMicrobitButton(action, key, callback)`、`onMicrobitIncline(incline, callback)`、`onMicrobitGesture(operation, callback)`。
- `microbitDisplayImage(json)`、`microbitDisplayCustomImage(json)`、`microbitDisplayText(value)`、`microbitSetBrightness(value)`、`microbitSetPixel(x, y, brightness)`、`microbitTurnOffPixel(x, y)`、`microbitClear()`。
- `microbitButton(action, key)`、`microbitInclined(incline)`、`microbitInclineAngle(incline)`、`microbitAcceleration(axis)`、`microbitLight()`、`microbitTemperature()`、`microbitCompassHeading()`、`microbitCompassField(axis)`、`microbitPinLevel(pin, level)`。

按键 action 是 `down` 或 `up`，key 是 `A` 或 `B`；incline 为 `LEFT` 或 `RIGHT`；axis 为 `i`、`x`、`y` 或 `z`；pin 是 `0`、`1` 或 `2`，level 是编辑器使用的字符串 `false`（高）或 `true`（低）。gesture 的选项是 `SHAKE`、`LOGOUP`、`LOGODOWN`、`SCREENUP`、`SCREENDOWN`、`FREEFALL`、`THREEG`、`SIXG`、`EIGHTG`。

点阵参数是编辑器字段的 JSON 字符串，包含 `title`、`index` 和 25 位 0/1 数组 `value`。预设 index 为 0–39，自定义 index 为空字符串。原始字符串原样保存，以便往返保留编辑器字段。

定义来自本机 Kitten4 硬件扩展 bundle。自动测试验证转换与字段校验。19 种积木已在本地编辑器导入显示，并在保存后反编译，与原实体 DSL 一致。尚未使用真实 micro:bit 验证连接或物理设备行为。

在仓库根目录运行 `node --test tests/microbit-blocks.test.js` 可检查转换；须先用 `npm ci` 安装依赖。
