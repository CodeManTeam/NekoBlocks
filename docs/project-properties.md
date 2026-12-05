# 作品初始属性与数据

作品文件为 JSON 格式的 BCM4，须包含 `theatre.actors`、`theatre.scenes` 和 `variables` 对象。使用下面的命令，路径含空格时请加引号；输出路径必须不存在，也不得与输入相同：

```powershell
node src/cli/project-properties-cli.js export <模板.bcm4> <新清单.json>
node src/cli/project-properties-cli.js describe <模板.bcm4> <新描述.json>
node src/cli/project-properties-cli.js apply <模板.bcm4> <清单.json> <新作品.bcm4>
```

`export` 输出可编辑清单，`describe` 输出只读表单描述，`apply` 校验后应用清单。Node API 从 `src/project/project-properties.js` 引入：`exportProperties(project)`、`describeProperties(project)` 和 `applyProperties(project, patch)`。`applyProperties` 返回副本，校验失败抛错且不修改输入；命令行校验失败不会创建输出。

清单格式：

```json
{
  "version": 1,
  "size": {"width": 960, "height": 720},
  "entities": [{"kind":"actors", "id":"角色ID", "x":120, "y":80, "scale":70, "rotation":0, "rotation_type":0, "visible":true, "draggable":true}],
  "variables": [{"id":"变量ID", "value":42, "visible":true, "theme":"score", "scale":1, "position":{"x":0,"y":0}, "offset":{"x":0,"y":0}}]
}
```

`version` 必须为 1；`size`、`entities` 和 `variables` 均可省略，条目中省略的属性保留原值。实体和变量必须使用作品中已有 ID，同一数组不允许重复 ID，未知字段会报错。实体 `kind` 为 `actors` 或 `scenes`；通用字段为 `name`、`x`、`y`、`scale`、`rotation`、`rotation_type`、`visible`、`draggable`，角色可用布尔值 `lock`，场景可用 `screen_name`。名称和屏幕名称必须含非空白字符且不超过 256 个字符；`rotation` 使用作品格式的弧度；`rotation_type` 为 0、1、2。颜色和透明度的持久化字段尚未取得可靠证据，不提供修改入口。造型及实体集合由素材管理接口负责。

变量和列表须已存在，支持作品中的 `any` 和 `list` 类型；不能通过此接口新建、重命名或更改作用域和类型，也不能修改云变量。`value` 对标量为字符串、有限数字、布尔值或 null，对列表为这些标量组成的数组。`visible` 为布尔值；样式 `theme` 限于本机作品中观察到的 `common`、`score`、`pure`。`position` 和 `offset` 必须同时提供数值 `x`、`y`；更新时保留原坐标对象中未识别的其他字段。为避免意外值，接口约束画布尺寸为整数 1–8192，坐标和旋转为有限数且绝对值不超过 1,000,000，实体缩放为 0–10,000，监视器缩放为 0.01–100，列表最多 100,000 项。这些是本接口的保守限制，不宣称是编辑器全部允许范围。

`describeProperties` 返回版本、表单 `schema`、画布尺寸以及实体和变量描述；变量条目提供 `id`、`name`、`type`、`global`，局部变量还提供 `entityId`，可编辑当前值位于 `properties`。描述中的 `schema.variable.value` 同时给出允许的标量类型和列表上限。描述是只读信息，不是可直接传给 `applyProperties` 的清单。

本机编辑器已导入验证角色坐标、缩放、隐藏、屏幕名称，以及全局和局部变量、列表的初始值与监视器显示。边界值和所有主题组合并未逐项实测。

透明度调查：本机 Kitten4 编辑器代码中，`self_set_effect_2` 的透明度分支通过运行时对象的 `set_alpha` 设置 `(100 - 值) / 100`；导出时则从作品文档复制角色、场景数据和积木工作区。本地 112 个输出作品中的 534 个角色/场景对象均未发现 alpha、opacity 或 transparency 属性。这些证据还不足以证明不存在其他持久化机制，因此不提供初始透明度属性。需要运行时设置时，可在角色的启动脚本中使用 `setEffect("1", 值)`；这是启动后执行的积木，并非编辑状态下的初始属性，且与其他启动脚本之间可能存在执行顺序差异。

可选的运行时初始化接口 `setRuntimeTransparency(project, kind, id, value)` 位于 `src/project/runtime-transparency.js`：返回副本，`value` 为整数 0–100，传 `null` 删除此接口生成的脚本；`inspectRuntimeTransparency(project, kind, id)` 查询设置。命令行分别为 `node src/cli/runtime-transparency-cli.js get <作品> <actors|scenes> <ID>` 和 `node src/cli/runtime-transparency-cli.js set <作品> <actors|scenes> <ID> <0–100|remove> <新作品>`。它生成独立的“开始运行 → 设置透明度”积木，保留已有脚本，重复设置会更新原来的脚本；如生成的积木被编辑或连接到其他积木，更新和删除会拒绝执行，请手动管理该脚本。新文件不会覆盖已有文件。该功能只在运行开始后生效，不能保证早于其他启动脚本执行，也不能保证之后不会被其他脚本修改。

例如 `node src/cli/runtime-transparency-cli.js set input.bcm4 actors <角色ID> 50 output.bcm4`；将 `50` 改为 `remove` 可删除工具生成的脚本，`get` 输出 `{"runtimeTransparency":50}`，没有该脚本时为 `null`。此值代表透明程度，0 为不透明、100 为完全透明；它不会检测或改写用户自行添加的透明度积木。其他编译流程如果替换整个实体工作区，也会替换这段启动脚本，需在编译后重新设置。

`output/runtime-transparency-validation.bcm4` 已在本机原生编辑器导入并运行：积木显示设置透明度为 50，运行时角色变淡，停止后恢复。编辑器保存后，接口可识别并更新或删除该脚本；更新为 75 的作品重新导入后积木显示 75，运行时角色变淡，删除后的作品重新导入时该角色工作区为空。
