# WeeeMake 积木

该盒提供 `weeLed`、`weeCarLight`、`weeDisplay`、`weeBuzzer`、`weeFan`、`weeServo`、`weeColor`、`weeRgb`、`weeMotor`，以及 `weeDistance`、`weeLight`、`weeSound`、`weeTemperatureHumidity`、`weePotentiometer`、`weeLine`、`weeJoystickX`、`weeJoystickY`、`weeTouch`、`weeInfrared`、`weeMotion`。字段顺序和可选值以 [实现中的积木定义](../src/blocks/weeemake-blocks.js) 为准，输入值可用表达式。

通用端口 `none/19/18/16/15` 对应未选择、A、B、C、D。颜色格式为 `#RRGGBB`。选项来自本机 Kitten4 硬件扩展定义，编译与反编译的结构及下拉选项已经测试。编辑器中样本的积木显示并连接；蜂鸣器音调使用数字型原生字段，样本 262 显示为 C4。连接、硬件代理和传感器/执行器行为尚未实测。

在仓库根目录运行 `node --test tests/weeemake-blocks.test.js` 可检查转换和字段选项；须先用 `npm ci` 安装依赖。
