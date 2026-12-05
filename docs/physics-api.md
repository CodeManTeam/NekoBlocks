# 物理积木盒

下面的接口对应本地编辑器中的旧版 physics 和新版 physics2；字段值必须为字符串字面量，数值输入为表达式。合法字段枚举见 `src/blocks/physics-specs.json`。目标角色使用 `__self` 或同场景角色 ID；不碰撞对象可为同场景其他角色 ID 或 `__edge`、`__edge_left`、`__edge_right`、`__edge_top`、`__edge_bottom`。这些积木目前仅接受角色脚本。

## physics

- `physicsSelfEnablePhysics()` → `self_enable_physics`（语句）
- `physicsSelfDisablePhysics()` → `self_disable_physics`（语句）
- `physicsSetActorAs(physics_body_type)` → `set_actor_as`（语句）
- `physicsAllowRotate(allow)` → `allow_rotate`（语句）
- `physicsSetGravity(value, dir)` → `set_gravity`（语句）
- `physicsSetGravityByOrientation(value)` → `set_gravity_by_orientation`（语句）
- `physicsSelfSetBoundary(physics_bound_type)` → `self_set_boundary`（语句）
- `physicsSelfSetMass(mass)` → `self_set_mass`（语句）
- `physicsSelfSetDensity(density)` → `self_set_density`（语句）
- `physicsSelfSetFriction(friction)` → `self_set_friction`（语句）
- `physicsSelfSetRestitution(restitution)` → `self_set_restitution`（语句）
- `physicsSelfTexture(texture_type)` → `self_texture`（语句）
- `physicsGetPhysicsProperty(sprite, attribute)` → `get_physics_property`（数值）
- `physicsSetVelocity(value, dir)` → `set_velocity`（语句）
- `physicsSetVelocityByVector(x_axis, y_axis)` → `set_velocity_by_vector`（语句）
- `physicsSetForce(value, dir)` → `set_force`（语句）
- `physicsSetForceByVector(x_axis, y_axis)` → `set_force_by_vector`（语句）

## physics2

- `physics2SetGravity(value, dir)` → `physics2_set_gravity`（语句）
- `physics2SetBoundary(physics_bound_type)` → `physics2_set_boundary`（语句）
- `physics2EnableForce(is_enable)` → `physics2_enable_force`（语句）
- `physics2SetActorAs(physics_body_type)` → `physics2_set_actor_as`（语句）
- `physics2ForbidBumpWith(sprite, is_bump)` → `physics2_forbid_bump_with`（语句）
- `physics2AllowRotate(is_allow)` → `physics2_allow_rotate`（语句）
- `physics2SetResilience(restitution)` → `physics2_set_resilience`（语句）
- `physics2SetRoughness(friction)` → `physics2_set_roughness`（语句）
- `physics2SetSpeed(value, dir)` → `physics2_set_speed`（语句）
- `physics2GetProperty(sprite, property)` → `physics2_get_property`（数值）
- `physics2SetMass(mass)` → `physics2_set_mass`（语句）
- `physics2SetTexture(texture_type)` → `physics2_set_texture`（语句）
- `physics2SetFlexibility(value)` → `physics2_set_flexibility`（语句）
- `physics2SetForce(dir, value)` → `physics2_set_force`（语句）
- `physics2SetForceInTime(time, dir, value)` → `physics2_set_force_in_time`（语句）

本地编辑器分别导入两盒所有积木并保存，反编译的实体 DSL 与输入一致；尚未验证实际物理模拟行为。

## 旧版兼容积木

- `physicsSelfEnableAngleConstraint()`：禁止旋转。
- `physicsSelfSetAirFriction(air_friction)`：设置空气阻力。
- `physicsSelfSetGravity(x, y)`：设置 XY 重力。
- `physicsSelfSetRoleCamp(role_camp)`：阵营为 `camp_red`、`camp_yellow`、`camp_blue` 或 `no_camp`。
- `physicsSelfSetStaticFriction(friction)`：设置静摩擦力。

五块均已在本地编辑器显示并保存，反编译结果与输入一致；运行未验证。

在仓库根目录运行 `node --test tests/physics-blocks.test.js` 可检查两代和旧版兼容积木的转换；须先用 `npm ci` 安装依赖。
