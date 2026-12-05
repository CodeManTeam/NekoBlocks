# 标准积木（实验）

`onCondition(condition, () => { ... })` 对应条件事件积木，条件支持现有布尔传感器或比较表达式。已验证结构往返和编辑器显示，触发行为未测。

`onGroupActivated(() => { ... })` 对应切换到当前屏幕事件；已验证结构往返和编辑器显示，触发行为未测。

`cloneIndex()`、`cloneCount(target)`、`cloneProperty(target, index, attribute)` 读取克隆信息，目标为 `"__self"` 或同场景角色 ID；属性使用原生字段值或该角色局部变量 ID。已验证结构往返，属性选项、编辑器显示及运行行为尚待逐项核实。

`cloneAt(target, x, y)` 在指定坐标克隆同场景其他角色，`disposeLegacyClone()` 保留旧版删除克隆积木；结构往返已测，编辑器与运行未测。

`syncTell(target, () => { ... })` 同步控制同场景其他角色，不能放在 `warp` 中；结构往返及限制已测，同步行为未测。

`tellActor(target, () => { ... })` 对应异步控制同场景其他角色的积木，也不能放在 `warp` 中；结构往返已测，运行行为未测。`decreaseCoordinate(axis, value)` 将指定 x 或 y 坐标减少，已验证结构往返。

`changeScale(direction, value)`、`setDimension(dimension, value)`、`changeDimension(dimension, direction, value)` 控制大小或宽高；方向为 `increase` / `decrease`，维度为 `width` / `height`。旧版尺寸块分别使用 `changeLegacyScale`、`changeLegacySize`、`changeLegacyDimension`。这些积木仅验证结构往返。

旧版特效和图层积木可用 `setLegacyEffect(effect, value)`、`changeLegacyEffect(effect, value)`、`changeLegacyEffect2(effect, value)`、`bringToTop()`、`changeLegacyLayer(value)`；特效字段为 `"0"` 至 `"7"`。目前仅验证结构往返。

旧版造型和渐变可用 `setLegacyCostume(id)`、`setLegacyCostumeIndex(index)`、`nextLegacyCostume()`、`legacyFadeIn(seconds)`、`legacyFadeOut(seconds)`；ID 须属于当前角色，仅验证结构往返。

`sayFor(mode, text, seconds)`、`sayUntilFinished(mode, text)` 支持说话和思考（`say` / `think`）；`askAndChoose(question, ...choices)` 提问并提供 1–4 个选项，`choice("select_content" | "select_index")` 读取选择结果。兼容旧版的 `legacyChoice()`、`legacyChoiceIndex()`、`showLegacyStageDialog(text)`、`changeLegacyCoordinate(axis, value)`、`glideLegacyCoordinate(axis, seconds, value)` 和 `onSelfMouse(action, callback)` 也可使用。以上仅验证结构往返。

`rotateAround(target, degrees)` 绕同场景其他角色旋转；旧版 `switchLegacySceneIndex(index)`、`resetLegacyTimer()`、`changeLegacyPenShade(value)`、`changeLegacyPenSize(value)`、`changeLegacyPenProperty(property, value)` 也支持结构往返。编辑器和运行行为未测。

`breakLoop()` 对应跳出循环积木，必须位于同一脚本内的循环中；跨角色控制的回调或函数不能借用外层循环。已验证结构和位置约束，实际跳出行为未测。旧版侦测 API `legacyScreenIs(state, index)`、`legacyActorAttribute(target, attribute)`、`legacyActorAttribute2(target, attribute)` 已验证结构往返。

`stageDialog(target, text)` 创建舞台对话，`target` 可为 `"__self"` 或同场景其他角色 ID。已验证结构往返及自己目标的编辑器显示，运行行为尚未验证。

`setActorVisibility(target, mode[, seconds])` 控制同场景其他角色或分组的显示和隐藏；`mode` 可为 `show`、`hide`、`grad_show`、`grad_hide`，渐变模式需要秒数。编辑器显示和实际行为尚未验证。

`clearEffects()` 清除图形特效，`flip("0" | "1")` 左右或上下翻转，`setRotationType("0" | "1" | "2")` 设置自由旋转、左右翻转或不旋转，`shake(seconds)` 抖动，`bounceAtEdge()` 碰到边缘反弹。

`disposeClone()` 删除本克隆体。`terminateProject()` 停止作品，`restartProject()` 重启作品；这两种积木必须是当前语句块最后一条。

2026-12-05：上述积木已通过结构往返，并在本机 Kitten4 打开 `output/standard-validation.bcm4`，确认名称、字段和连接显示；行为尚未逐项实测。上述类别仍有其他未支持积木。

动作与外观：`setCoordinate(axis, value)` 设置 `x` 或 `y`；`glideTo(x, y, seconds)` 滑行到指定位置；`glideCoordinate(axis, direction, seconds, value)` 在给定时间内按 `increase` 或 `decrease` 改变坐标；`setDraggable("1" | "0")` 开关拖动；`fadeVisibility("show" | "hide", seconds)` 渐显隐；`changeEffect(effect, direction, value)` 调整特效，effect 为编辑器枚举字符串 `"0"` 至 `"7"`。各下拉选项和输入连接已在本机编辑器确认，运行行为尚未逐项实测。

事件与控制：`onKey("down" | "up", keyCode, () => { ... })` 接受数字键码字符串或 `"any"`；`onSwipe("up" | "down" | "left" | "right", () => { ... })` 对应手机滑动事件。`waitUntil(condition)` 等待条件成立，`repeatUntil(condition, () => { ... })` 重复直到条件成立；目前条件接受比较与布尔传感器，不支持在这两个 API 中直接使用 `&&` 或 `||`。

2026-12-05：`output/control-events-validation.bcm4` 在本机编辑器中确认键盘事件、滑动事件和控制积木的显示与连接；实际按键、滑动和条件行为尚需单独运行验证。

画笔：`stampImage()` 盖图像印章，`beginPenPath()`、`closePenPath()` 设置填充起点和终点，`setPenPath("start_point" | "end_point")` 选择端点，`setPenLayer("above" | "below")` 设置角色与画笔图层关系。`changePenSize(direction, value)` 改变粗细；`setPenProperty(property, value)` 和 `changePenProperty(property, direction, value)` 设置或改变 `hue`、`saturation`、`brightness`、`alpha`。direction 为 `increase` 或 `decrease`。2026-12-05 样本已确认编辑器显示和连接，绘制行为尚未逐项实测。

`broadcast(message)` 发送不等待的广播，`broadcastAndWait(message)` 等待接收脚本，`onMessage(message, callback)` 监听消息；三者支持动态表达式。字符串字面量会注册消息名，`messageRef("消息")` 表示原生消息下拉影子。已验证结构往返，动态匹配和并发行为尚未实测。

`faceTarget(target)` 可面向 `"__mouse"`、`"__random"` 或同场景其他角色 ID；`moveToTarget(target)` 可移动至 `"__pointer"`、`"__random"` 或同场景其他角色 ID。两者目前仅支持角色，已做编译、反编译及目标校验，尚未做编辑器和运行验证。
