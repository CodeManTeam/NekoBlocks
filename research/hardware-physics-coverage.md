# 硬件、海龟与物理逐块审计

证据：结构为 JavaScript → 原生积木 → DSL 自动往返；显示/保存为本机 Kitten4 编辑器导入并保存后反编译一致。运行行为和外接设备均未实测。字段枚举、输入名及限制分别见模块规格 JSON 和 API 文档。

## Arduino

| 原生积木 | 接口 | 结构 | 编辑器显示及保存 | 运行 |
| --- | --- | --- | --- | --- |
| `set_digital_port_status` | `arduinoSetDigitalPortStatus` | 有 | 有 | 未测 |
| `set_pwm_port_value` | `arduinoSetPwmPortValue` | 有 | 有 | 未测 |
| `is_digital_port_status` | `arduinoIsDigitalPortStatus` | 有 | 有 | 未测 |
| `get_analog_port_value` | `arduinoGetAnalogPortValue` | 有 | 有 | 未测 |
| `servo_motor_angle` | `arduinoServoMotorAngle` | 有 | 有 | 未测 |
| `led_light` | `arduinoLedLight` | 有 | 有 | 未测 |
| `led_light_intensity` | `arduinoLedLightIntensity` | 有 | 有 | 未测 |
| `dc_single_motor_turn` | `arduinoDcSingleMotorTurn` | 有 | 有 | 未测 |
| `dc_single_motor_speed` | `arduinoDcSingleMotorSpeed` | 有 | 有 | 未测 |
| `dc_both_motor_turn` | `arduinoDcBothMotorTurn` | 有 | 有 | 未测 |
| `dc_both_motor_speed` | `arduinoDcBothMotorSpeed` | 有 | 有 | 未测 |
| `pwm_double_motor` | `arduinoPwmDoubleMotor` | 有 | 有 | 未测 |
| `buzzer_sound` | `arduinoBuzzerSound` | 有 | 有 | 未测 |
| `set_buzzer_port_value` | `arduinoSetBuzzerPortValue` | 有 | 有 | 未测 |
| `shake_sensor` | `arduinoShakeSensor` | 有 | 有 | 未测 |
| `shake_sensor_intensity` | `arduinoShakeSensorIntensity` | 有 | 有 | 未测 |
| `set_relay_port_status` | `arduinoSetRelayPortStatus` | 有 | 有 | 未测 |
| `is_get_sound` | `arduinoIsGetSound` | 有 | 有 | 未测 |
| `get_sound_intensity` | `arduinoGetSoundIntensity` | 有 | 有 | 未测 |
| `is_get_light` | `arduinoIsGetLight` | 有 | 有 | 未测 |
| `get_light_sensor_intensity` | `arduinoGetLightSensorIntensity` | 有 | 有 | 未测 |
| `get_fire_sensor_intensity` | `arduinoGetFireSensorIntensity` | 有 | 有 | 未测 |
| `is_switch_on` | `arduinoIsSwitchOn` | 有 | 有 | 未测 |
| `is_button_pressed` | `arduinoIsButtonPressed` | 有 | 有 | 未测 |
| `is_sensor_touched` | `arduinoIsSensorTouched` | 有 | 有 | 未测 |
| `is_limit_switch_pressed` | `arduinoIsLimitSwitchPressed` | 有 | 有 | 未测 |
| `is_sensor_level` | `arduinoIsSensorLevel` | 有 | 有 | 未测 |
| `infrared_sensor_switch` | `arduinoInfraredSensorSwitch` | 有 | 有 | 未测 |
| `is_sensor_get_line` | `arduinoIsSensorGetLine` | 有 | 有 | 未测 |
| `is_get_sport` | `arduinoIsGetSport` | 有 | 有 | 未测 |
| `is_get_high_temp` | `arduinoIsGetHighTemp` | 有 | 有 | 未测 |
| `is_get_magnetic` | `arduinoIsGetMagnetic` | 有 | 有 | 未测 |
| `is_color_picked` | `arduinoIsColorPicked` | 有 | 有 | 未测 |
| `hcsr04_get_distance` | `arduinoHcsr04GetDistance` | 有 | 有 | 未测 |
| `dht11_get_temp_humi` | `arduinoDht11GetTempHumi` | 有 | 有 | 未测 |
| `get_press_intensity` | `arduinoGetPressIntensity` | 有 | 有 | 未测 |
| `soil_sensor_get_humi` | `arduinoSoilSensorGetHumi` | 有 | 有 | 未测 |
| `grayscale_sensor_get` | `arduinoGrayscaleSensorGet` | 有 | 有 | 未测 |
| `get_potentiometer_turn_angle` | `arduinoGetPotentiometerTurnAngle` | 有 | 有 | 未测 |
| `get_resistance_intensity` | `arduinoGetResistanceIntensity` | 有 | 有 | 未测 |
| `joystick_get_x_value` | `arduinoJoystickGetXValue` | 有 | 有 | 未测 |
| `joystick_get_y_value` | `arduinoJoystickGetYValue` | 有 | 有 | 未测 |
| `is_joystick_pressed` | `arduinoIsJoystickPressed` | 有 | 有 | 未测 |

## 物理

| 原生积木 | 接口 | 结构 | 编辑器显示及保存 | 运行 |
| --- | --- | --- | --- | --- |
| `self_enable_physics` | `physicsSelfEnablePhysics` | 有 | 有 | 未测 |
| `self_disable_physics` | `physicsSelfDisablePhysics` | 有 | 有 | 未测 |
| `set_actor_as` | `physicsSetActorAs` | 有 | 有 | 未测 |
| `allow_rotate` | `physicsAllowRotate` | 有 | 有 | 未测 |
| `set_gravity` | `physicsSetGravity` | 有 | 有 | 未测 |
| `set_gravity_by_orientation` | `physicsSetGravityByOrientation` | 有 | 有 | 未测 |
| `self_set_boundary` | `physicsSelfSetBoundary` | 有 | 有 | 未测 |
| `self_set_mass` | `physicsSelfSetMass` | 有 | 有 | 未测 |
| `self_set_density` | `physicsSelfSetDensity` | 有 | 有 | 未测 |
| `self_set_friction` | `physicsSelfSetFriction` | 有 | 有 | 未测 |
| `self_set_restitution` | `physicsSelfSetRestitution` | 有 | 有 | 未测 |
| `self_texture` | `physicsSelfTexture` | 有 | 有 | 未测 |
| `get_physics_property` | `physicsGetPhysicsProperty` | 有 | 有 | 未测 |
| `set_velocity` | `physicsSetVelocity` | 有 | 有 | 未测 |
| `set_velocity_by_vector` | `physicsSetVelocityByVector` | 有 | 有 | 未测 |
| `set_force` | `physicsSetForce` | 有 | 有 | 未测 |
| `set_force_by_vector` | `physicsSetForceByVector` | 有 | 有 | 未测 |
| `physics2_set_gravity` | `physics2SetGravity` | 有 | 有 | 未测 |
| `physics2_set_boundary` | `physics2SetBoundary` | 有 | 有 | 未测 |
| `physics2_enable_force` | `physics2EnableForce` | 有 | 有 | 未测 |
| `physics2_set_actor_as` | `physics2SetActorAs` | 有 | 有 | 未测 |
| `physics2_forbid_bump_with` | `physics2ForbidBumpWith` | 有 | 有 | 未测 |
| `physics2_allow_rotate` | `physics2AllowRotate` | 有 | 有 | 未测 |
| `physics2_set_resilience` | `physics2SetResilience` | 有 | 有 | 未测 |
| `physics2_set_roughness` | `physics2SetRoughness` | 有 | 有 | 未测 |
| `physics2_set_speed` | `physics2SetSpeed` | 有 | 有 | 未测 |
| `physics2_get_property` | `physics2GetProperty` | 有 | 有 | 未测 |
| `physics2_set_mass` | `physics2SetMass` | 有 | 有 | 未测 |
| `physics2_set_texture` | `physics2SetTexture` | 有 | 有 | 未测 |
| `physics2_set_flexibility` | `physics2SetFlexibility` | 有 | 有 | 未测 |
| `physics2_set_force` | `physics2SetForce` | 有 | 有 | 未测 |
| `physics2_set_force_in_time` | `physics2SetForceInTime` | 有 | 有 | 未测 |
| `self_enable_angle_constraint` | `physicsSelfEnableAngleConstraint` | 有 | 有 | 未测 |
| `self_set_air_friction` | `physicsSelfSetAirFriction` | 有 | 有 | 未测 |
| `self_set_gravity` | `physicsSelfSetGravity` | 有 | 有 | 未测 |
| `self_set_role_camp` | `physicsSelfSetRoleCamp` | 有 | 有 | 未测 |
| `self_set_static_friction` | `physicsSelfSetStaticFriction` | 有 | 有 | 未测 |

## micro:bit

| 原生积木 | 结构 | 编辑器显示及保存 | 运行 |
| --- | --- | --- | --- |
| `microbit_when_press_key` | 有 | 有 | 未测 |
| `microbit_when_incline` | 有 | 有 | 未测 |
| `microbit_when_be_operated` | 有 | 有 | 未测 |
| `microbit_display_lattice_image` | 有 | 有 | 未测 |
| `microbit_display_custom_lattice_image` | 有 | 有 | 未测 |
| `microbit_display_text` | 有 | 有 | 未测 |
| `microbit_set_light_intensity` | 有 | 有 | 未测 |
| `microbit_set_xy_light_intensity` | 有 | 有 | 未测 |
| `microbit_turn_off_xy_light` | 有 | 有 | 未测 |
| `microbit_clear_screen` | 有 | 有 | 未测 |
| `microbit_is_press_key` | 有 | 有 | 未测 |
| `microbit_is_incline` | 有 | 有 | 未测 |
| `microbit_get_incline_angle` | 有 | 有 | 未测 |
| `microbit_get_acceleration` | 有 | 有 | 未测 |
| `microbit_get_light_intensity` | 有 | 有 | 未测 |
| `microbit_get_temperature` | 有 | 有 | 未测 |
| `microbit_get_compass_heading` | 有 | 有 | 未测 |
| `microbit_get_compass_field_strength` | 有 | 有 | 未测 |
| `microbit_is_pin_level` | 有 | 有 | 未测 |

## 海龟

| 原生积木 | 结构 | 编辑器显示及保存 | 运行 |
| --- | --- | --- | --- |
| `wood_block_set` | 有 | 有 | 未测 |
| `wood_block_get` | 有 | 有 | 未测 |
