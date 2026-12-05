# 运算、侦测与数据积木覆盖审计

范围：本机 Kitten4 编辑器工具箱中列出的运算、侦测、变量、列表、云变量及云列表。表格来自本机 bundle 的静态工具箱列表和编译器代码审阅，不代表设备功能或服务已正常运行。

标记：“结构”表示已实现原生积木创建和解析的路径，并有对应模块测试或既有往返测试，不保证所有变体；“编辑器/运行”只记录有证据的结论，空缺统一标为待验证。云服务、摄像头、麦克风、传感器、登录等不能仅通过序列化验证。表中每个积木类型不等于全量功能完成。

## 运算

| 原生类型 | 字段、输入及限制 | 结构 | 编辑器 / 运行 |
|---|---|---|---|
| `shadow_number` | 基本输入形状；未覆盖的变体待核对 | 基本路径 | 待逐项验证 |
| `math_arithmetic` | ADD/MINUS/MULTIPLY/DIVIDE/POWER | 基本路径 | 待逐项验证 |
| `random` | 范围；具体随机分布待运行验证 | 基本路径 | 待逐项验证 |
| `math_number_property` | EVEN/ODD/PRIME/WHOLE/POSITIVE/NEGATIVE | 基本路径 | 待逐项验证 |
| `divisible_by` | 基本输入形状；未覆盖的变体待核对 | 基本路径 | 待逐项验证 |
| `logic_operation` | AND/OR；JS &&/|| 另编译成短路分支 | 基本路径 | 待逐项验证 |
| `calculate` | 基本输入形状；未覆盖的变体待核对 | 基本路径 | 待逐项验证 |
| `math_single` | ROOT/ABS/NEG/LN/LOG10/EXP/POW10 | 基本路径 | 待逐项验证 |
| `math_modulo` | 基本输入形状；未覆盖的变体待核对 | 基本路径 | 待逐项验证 |
| `math_trig` | SIN/COS/TAN/ASIN/ACOS/ATAN | 基本路径 | 待逐项验证 |
| `math_round` | ROUND/ROUNDUP/ROUNDDOWN | 基本路径 | 待逐项验证 |
| `logic_compare` | EQ/NEQ/LT/LTE/GT/GTE；JS 可用 notEquals | 基本路径 | 待逐项验证 |
| `logic_boolean` | 基本输入形状；未覆盖的变体待核对 | 基本路径 | 待逐项验证 |
| `logic_negate` | 基本输入形状；未覆盖的变体待核对 | 基本路径 | 待逐项验证 |
| `shadow_text` | 基本输入形状；未覆盖的变体待核对 | 基本路径 | 待逐项验证 |
| `convert_type` | 基本输入形状；未覆盖的变体待核对 | 基本路径 | 待逐项验证 |
| `text_join` | items 2–1000；更少项不支持 | 基本路径 | 待逐项验证 |
| `text_length` | 基本输入形状；未覆盖的变体待核对 | 基本路径 | 待逐项验证 |
| `text_select_changeable` | items=1/2；更复杂 mutation 不支持 | 基本路径 | 待逐项验证 |
| `text_contain` | 基本输入形状；未覆盖的变体待核对 | 基本路径 | 待逐项验证 |
| `text_split` | 基本输入形状；未覆盖的变体待核对 | 基本路径 | 待逐项验证 |

## 侦测

| 原生类型 | 字段、输入及限制 | 结构 | 编辑器 / 运行 |
|---|---|---|---|
| `mouse_down` | down/click/up；mouseup 行为待实测 | 基本路径 | 待逐项验证 |
| `check_key` | down/up，数值键码/any；具体焦点、按键状态待实测 | 基本路径 | 待逐项验证 |
| `bump` | 当前/同场景角色、组、阵营；鼠标及边缘，其他对象未验证 | 基本路径 | 待逐项验证 |
| `bump_into_color` | 同场景对象和 #RRGGBB；碰撞行为待实测 | 基本路径 | 待逐项验证 |
| `self_out_of_boundary` | 0/1/2/3/4；边缘检测待实测 | 基本路径 | 待逐项验证 |
| `check_screen` | 场景影子 ID、动态场景表达式、true/false | 基本路径 | 动态输入结构往返通过；运行待验证 |
| `get_3` | 当前/同场景角色的内置 0–17 或所属局部标量 UUID；待实测 | 基本路径 | 待逐项验证 |
| `self_distance_to` | 鼠标/同场景角色；运行值待实测 | 基本路径 | 待逐项验证 |
| `get_orientation` | X/Y；需设备方向传感器及权限 | 基本路径 | 待逐项验证 |
| `get_mouse_info` | x/y；已在本机交互立方体运行验证 | 基本路径 | 编辑器显示；拖拽使用 x/y 已运行验证 |
| `get_stage_info` | width/height | 基本路径 | 待逐项验证 |
| `get_time` | year/month/date/week/week_num/hour/minute/second | 基本路径 | 待逐项验证 |
| `set_timer_state` | start/stop/reset | 基本路径 | 待逐项验证 |
| `get_timer` | 基本输入形状；未覆盖的变体待核对 | 基本路径 | 待逐项验证 |
| `show_hide_timer` | show/hide | 基本路径 | 待逐项验证 |
| `enable_voice_detection` | open/close；需麦克风权限 | 基本路径 | 待逐项验证 |
| `get_voice_volume` | 需麦克风权限 | 基本路径 | 待逐项验证 |

## 变量

| 原生类型 | 字段、输入及限制 | 结构 | 编辑器 / 运行 |
|---|---|---|---|
| `variables_get` | 可访问标量；局部变量须已有并以 ID 引用 | 基本路径 | 既有隔离作品部分运行；具体变体待核对 |
| `variables_set` | 可访问标量；作用域以模板为准 | 基本路径 | 既有隔离作品部分运行；具体变体待核对 |
| `change_variable` | 标量增量；作用域以模板为准 | 基本路径 | 既有隔离作品部分运行；具体变体待核对 |
| `show_hide_variable` | show/hide；标量 | 基本路径 | 待逐项验证 |
| `show_variable` / `hide_variable` | 旧版字段 `valname`；可访问标量 ID | 结构往返 | 待编辑器和运行验证 |

## 列表

| 原生类型 | 字段、输入及限制 | 结构 | 编辑器 / 运行 |
|---|---|---|---|
| `lists_get` | 已有全局或本实体局部列表；局部及同名时保留 ID | 基本路径 | 局部列表样本显示并运行：添加 5、检查包含并显示、替换首项后显示 9 |
| `lists_append` | 已有可访问列表 | 基本路径 | 局部列表添加 5 已运行验证 |
| `lists_insert_value` | 已有可访问列表；索引待实测 | 基本路径 | 待逐项验证 |
| `lists_delete` | first/last/all；边界及全部删除行为待复测 | 基本路径 | 既有隔离作品部分运行；具体变体待核对 |
| `lists_replace` | first/last；边界及其他模式待验证 | 基本路径 | 隔离作品验证第 1 项替换为 9 |
| `lists_copy` | 已有可访问列表；其他情况待验证 | 基本路径 | 全局列表隔离作品验证复制后第 1 项为 9 |
| `lists_get_value` | first/last；正索引解释见本机运行时代码 | 基本路径 | 隔离作品验证读取第 1 项；其他模式待验证 |
| `lists_length` | 已有可访问列表 | 基本路径 | 既有隔离作品部分运行；具体变体待核对 |
| `lists_index_of` | 已有可访问列表；其他输入和边界待实测 | 基本路径 | 全局列表隔离作品中查找首项 5 返回 1 |
| `lists_is_exist` | 已有可访问列表；相等性和缺失值待实测 | 基本路径 | 局部及全局隔离作品中包含 5 返回真 |
| `show_hide_list` | show/hide；已有可访问列表 | 基本路径 | 局部列表显示已运行验证；隐藏待验证 |

## 云变量

| 原生类型 | 字段、输入及限制 | 结构 | 编辑器 / 运行 |
|---|---|---|---|
| `cloud_variables_get` | public/private；联网身份/权限未验证 | 基本路径 | 依赖云服务；联网未验证 |
| `cloud_variables_set` | public/private；联网写入/权限未验证 | 基本路径 | 依赖云服务；联网未验证 |
| `change_cloud_variable` | increase/decrease；联网写入未验证 | 基本路径 | 依赖云服务；联网未验证 |
| `show_hide_cloud_variable` | show/hide；联网未验证 | 基本路径 | 依赖云服务；联网未验证 |
| `show_ranking` | 已有 private 云变量；联网未验证 | 基本路径 | 依赖云服务；联网未验证 |
| `hide_ranking` | 联网未验证 | 基本路径 | 依赖云服务；联网未验证 |
| `is_ranking_show_hide` | show/hide；运行未验证 | 基本路径 | 依赖云服务；联网未验证 |
| `username_get` | 账号/在线状态未验证 | 基本路径 | 依赖云服务；联网未验证 |
| `user_id_get` | 账号/在线状态未验证 | 基本路径 | 依赖云服务；联网未验证 |
| `connected_users_get` | JavaScript 与 DSL 支持，联网未验证 | 基本路径 | 依赖云服务；联网未验证 |

## 云列表

| 原生类型 | 字段、输入及限制 | 结构 | 编辑器 / 运行 |
|---|---|---|---|
| `cloud_lists_append` | first/last；公共云列表 ID | 基本路径 | 依赖云服务；联网未验证 |
| `cloud_lists_insert_value` | 公共云列表 ID；索引待实测 | 基本路径 | 依赖云服务；联网未验证 |
| `cloud_lists_delete` | nth/last/all | 基本路径 | 依赖云服务；联网未验证 |
| `cloud_lists_replace` | nth/last | 基本路径 | 依赖云服务；联网未验证 |
| `cloud_lists_get_value` | nth/last | 基本路径 | 依赖云服务；联网未验证 |
| `cloud_lists_length` | 公共云列表 ID | 基本路径 | 依赖云服务；联网未验证 |
| `cloud_lists_index_of` | 公共云列表 ID；返回值待实测 | 基本路径 | 依赖云服务；联网未验证 |
| `cloud_lists_is_exist` | 公共云列表 ID；相等性待实测 | 基本路径 | 依赖云服务；联网未验证 |
| `show_hide_cloud_list` | show/hide | 基本路径 | 依赖云服务；联网未验证 |

## 尚需处理

- 为每种字段选项、输入结构及 mutation 取得编辑器保存样本；当前不少映射基于编辑器定义，尚未逐个导入。
- 侦测场景的动态输入运行、非同场景对象及编辑器对组、阵营的真实行为需样本证实；`get_3` 的角色变量仅处理目标角色的已有局部标量。
- 同名全局列表结构往返保留 ID；末项、复制和删除边界须实际运行。
- 云 API 需要模板中已有真实变量和列表；本机离线镜像未验证权限、同步、错误和运行行为。
- 运算、文本的类型转换、文本索引、布尔和逻辑短路行为需运行验证；`logicAnd/logicOr` 对应原生逻辑积木，JavaScript 的 `&&/||` 使用条件分支实现短路，两者不可无条件视为相同。
