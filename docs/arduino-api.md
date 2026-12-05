# Arduino 积木盒

以下调用对应本地 Kitten4 Arduino 工具盒的 43 块，字段参数使用字符串字面量，数值输入可以是表达式；合法字段值见 `src/blocks/arduino-specs.json`。编译会开启模板中的 Arduino 工具盒。

- `arduinoSetDigitalPortStatus(pin, status)` → `set_digital_port_status`（语句）
- `arduinoSetPwmPortValue(pin, value)` → `set_pwm_port_value`（语句）
- `arduinoIsDigitalPortStatus(pin, status)` → `is_digital_port_status`（布尔值）
- `arduinoGetAnalogPortValue(pin)` → `get_analog_port_value`（数值）
- `arduinoServoMotorAngle(pin, angle)` → `servo_motor_angle`（语句）
- `arduinoLedLight(pin, switch)` → `led_light`（语句）
- `arduinoLedLightIntensity(pin, intensity)` → `led_light_intensity`（语句）
- `arduinoDcSingleMotorTurn(pin, switch)` → `dc_single_motor_turn`（语句）
- `arduinoDcSingleMotorSpeed(pin, intensity)` → `dc_single_motor_speed`（语句）
- `arduinoDcBothMotorTurn(pin, switch)` → `dc_both_motor_turn`（语句）
- `arduinoDcBothMotorSpeed(pin, intensity)` → `dc_both_motor_speed`（语句）
- `arduinoPwmDoubleMotor(pin_pairs, direction, intensity)` → `pwm_double_motor`（语句）
- `arduinoBuzzerSound(pin, switch)` → `buzzer_sound`（语句）
- `arduinoSetBuzzerPortValue(pin, value)` → `set_buzzer_port_value`（语句）
- `arduinoShakeSensor(pin, switch)` → `shake_sensor`（语句）
- `arduinoShakeSensorIntensity(pin, intensity)` → `shake_sensor_intensity`（语句）
- `arduinoSetRelayPortStatus(pin, status)` → `set_relay_port_status`（语句）
- `arduinoIsGetSound(pin)` → `is_get_sound`（布尔值）
- `arduinoGetSoundIntensity(pin)` → `get_sound_intensity`（数值）
- `arduinoIsGetLight(pin)` → `is_get_light`（布尔值）
- `arduinoGetLightSensorIntensity(pin)` → `get_light_sensor_intensity`（数值）
- `arduinoGetFireSensorIntensity(pin)` → `get_fire_sensor_intensity`（数值）
- `arduinoIsSwitchOn(pin, status)` → `is_switch_on`（布尔值）
- `arduinoIsButtonPressed(pin, status)` → `is_button_pressed`（布尔值）
- `arduinoIsSensorTouched(pin, status)` → `is_sensor_touched`（布尔值）
- `arduinoIsLimitSwitchPressed(pin, status)` → `is_limit_switch_pressed`（布尔值）
- `arduinoIsSensorLevel(pin, status)` → `is_sensor_level`（布尔值）
- `arduinoInfraredSensorSwitch(pin)` → `infrared_sensor_switch`（布尔值）
- `arduinoIsSensorGetLine(pin, status)` → `is_sensor_get_line`（布尔值）
- `arduinoIsGetSport(pin)` → `is_get_sport`（布尔值）
- `arduinoIsGetHighTemp(pin)` → `is_get_high_temp`（布尔值）
- `arduinoIsGetMagnetic(pin)` → `is_get_magnetic`（布尔值）
- `arduinoIsColorPicked(pin_red, pin_green, pin_blue, color)` → `is_color_picked`（布尔值）
- `arduinoHcsr04GetDistance(pin_TRI, pin_ECH)` → `hcsr04_get_distance`（数值）
- `arduinoDht11GetTempHumi(pin, sensor_type)` → `dht11_get_temp_humi`（数值）
- `arduinoGetPressIntensity(pin)` → `get_press_intensity`（数值）
- `arduinoSoilSensorGetHumi(pin)` → `soil_sensor_get_humi`（数值）
- `arduinoGrayscaleSensorGet(pin)` → `grayscale_sensor_get`（数值）
- `arduinoGetPotentiometerTurnAngle(pin)` → `get_potentiometer_turn_angle`（数值）
- `arduinoGetResistanceIntensity(pin)` → `get_resistance_intensity`（数值）
- `arduinoJoystickGetXValue(pin)` → `joystick_get_x_value`（数值）
- `arduinoJoystickGetYValue(pin)` → `joystick_get_y_value`（数值）
- `arduinoIsJoystickPressed(pin)` → `is_joystick_pressed`（布尔值）

本机编辑器已导入并显示 43 块，保存后反编译与输入实体 DSL 一致。尚未通过真实 Arduino 和传感器验证执行。

在仓库根目录运行 `node --test tests/arduino-blocks.test.js` 可检查编译、反编译及字段值；须先用 `npm ci` 安装依赖。
