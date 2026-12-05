# 普通积木逐项审计（进行中）

证据分级：`结构`指 JS → 原生积木 → DSL 自动往返，`显示`指本机编辑器导入并读取积木及连接，`运行`只记录实际行为。空白不代表失败。所有结论仅针对已列选项，并非该类全部模式。

| 盒子 / 原生积木 | 定义与字段输入 | 结构 | 编辑器显示 | 运行及外部依赖 |
| --- | --- | --- | --- | --- |
| 事件 start_on_click、sprite_on_tap、start_as_a_mirror、self_listen、backdrop_on_change | 已有实现，具体范围见 JavaScript API | 有 | 部分历史样本 | 部分事件未实测 |
| 事件 on_keydown、on_swipe | 按下/松开、数字键码/any；四个方向 | 有 | 有 | 按键及手机滑动未实测 |
| 事件 self_on_tap | 自身鼠标点击、按下、松开 | 有 | 未测 | 未测 |
| 事件 self_broadcast | 字符串消息；注册消息 | 有 | 未测 | 并发行为未测 |
| 事件 self_broadcast_and_wait | 字符串消息 | 有 | 历史样本 | 等待行为未全面实测 |
| 事件 terminate、restart、dispose_clone | 无字段；停止/重启必须末尾 | 有 | 有 | 未测 |
| 事件 when | 条件及事件体 | 有 | 有 | 未测 |
| 事件 on_running_group_activated | 无参数事件及后续语句 | 有 | 有 | 触发未测 |
| 事件 get_current_clone_index、get_clone_num、get_clone_index_property | 当前序号、同场景角色克隆数、角色属性及局部变量 | 有 | 当前序号已显示 | 克隆运行未测 |
| 控制 repeat_forever、repeat_n_times、controls_if、wait、warp | 既有实现，条件等受限 | 有 | 历史样本 | 部分运行过 |
| 控制 controls_if_1 | 工具箱别名，编辑器 XML 实际生成 controls_if | 有 | 同 controls_if | 同 controls_if |
| 控制 repeat_forever_until、wait_until | 单一布尔传感器或比较条件 | 有 | 有 | 未测 |
| 控制 clone | 同场景其他角色，坐标输入 | 有 | 未测 | 克隆运行未测 |
| 控制 sync_tell | 同场景其他角色及嵌套语句；一步执行内禁止 | 有 | 未测 | 同步行为未测 |
| 控制 break | 限制在同一脚本的循环中，支持嵌套条件 | 有 | 未测 | 跳出行为未测 |
| 控制 tell | JS 与 JSON 均校验同场景其他角色 | 有 | 未测 | 异步行为未测 |
| 动作 self_go_forward、self_rotate、self_point_towards、self_move_to、self_change_coordinate、self_set_rotation_type、self_shake、self_bounce_off_edge | 现有范围含增加坐标、旋转模式和抖动 | 有 | 多数显示 | 部分历史运行；其余未测 |
| 动作 self_set_position、self_glide_to、self_glide_coordinate、self_set_draggable | 按字段和数值输入映射 | 有 | 有 | 未测 |
| 动作 self_face_to、self_move_specify | 鼠标、随机、同场景角色 | 有 | 未测 | 未测 |
| 外观 set_costume、self_prev_next_style、self_appear、self_disappear | 现有 API 模式 | 有 | 历史样本 | 未全面实测 |
| 外观 self_set_effect_2 | 8 种特效字段及对应控制器范围 | 有 | 八种选项已显示 | 实际渲染未测 |
| 外观 self_clear_effects、self_flip、self_gradually_show_hide、self_change_effect_3 | 选项来自编辑器定义 | 有 | 有 | 未测 |
| 外观 create_stage_dialog | 自己或同场景角色，文本输入 | 有 | 自己及文本已显示 | 未测 |
| 外观 set_entity_show_hide | 同场景其他角色或分组的显示、隐藏及渐显隐 | 有 | 未测 | 未测 |
| 外观 self_change_scale_2、set_width_height_scale、add_width_height_scale_2 及旧版尺寸块 | 缩放增减、宽高设定与增减 | 有 | 未测 | 未测 |
| 外观 self_set_effect、self_change_effect、self_change_effect_2、set_top、self_change_layer | 旧版特效与图层 | 有 | 未测 | 未测 |
| 外观 set_costume_by_id、set_costume_by_index、self_next_style、self_gradually_appear、self_gradually_disappear | 旧版造型及渐变 | 有 | 未测 | 未测 |
| 外观 self_dialog、self_dialog_wait、show_stage_dialog、ask_and_choose、get_choice_or_index、get_choice、get_choice_index | 对话及 1–4 项选择与结果 | 有 | 未测 | 未测 |
| 动作 self_change_position、self_glide_position | 旧版坐标变化及滑行 | 有 | 未测 | 未测 |
| 动作 self_rotate_around | 围绕同场景其他角色旋转 | 有 | 未测 | 未测 |
| 事件 set_scene_by_index、侦测 reset_timer | 旧版按编号切换屏幕及重置计时器 | 有 | 未测 | 未测 |
| 侦测 check_sence、get、get_2 | 旧版屏幕判断与角色属性 | 有 | 未测 | 未测 |
| 声音 play_audio_2、play_audio_and_wait_2、stop_audio_2、set_volume_or_rate_2、change_volume_or_rate_2 | 名称/编号表达式；音量/音速；增减 | 有 | 多数显示 | 音频素材与播放未测 |
| 声音 play_words_audio、play_words_audio_wait、self_ask_record、play_ask_record、set_speaking_language、stop_all_audios、midi_wait | 参数映射见 sound-api | 有 | 部分显示 | 语音服务、录音和播放未测 |
| 声音 MIDI 播放、列播放、列数据和事件 | 数字音符、MIDI 资源、乐器、速度、单列/区间、音符/列事件，详见 sound-api | 有 | 已确认显示及连接 | 素材播放和事件未测 |
| 声音资源选择器 get_audios、get_whole_audios、get_midis、get_any_midis、get_whole_midis | 资源 ID 或支持的 all/any 选项 | 有 | 保存重开未测 | 真实资源未测 |
| 声音 midi_get、midi_play_note | 原生 0–87 音符下拉索引；播放含节拍输入 | 有 | C4 选项已显示 | 音频播放未测 |
| 声音 get_notes | 22 个自然音下拉影子块 | 有 | 未测 | 未测 |
| 声音旧版 play_audio、play_audio_and_wait、set_volume_or_rate、change_volume_or_rate | 声音字段与音量/音速输入 | 有 | 未测 | 设备/音频依赖未测 |
| 画笔 self_pen_down、self_pen_up、clear_drawing、self_set_pen_size、self_set_pen_color、set_fill_style | 既有映射 | 有 | 历史样本 | 部分历史运行 |
| 画笔 image_stamp、pen_begin_path、pen_close_path、set_pen_path、set_layer_with_pen、self_change_pen_size_2、self_set_pen_color_property、self_change_pen_color_property_2 | 字段和数值输入 | 有 | 有 | 绘制未测 |
| 画笔 stamp | 文本、尺寸及三种对齐 | 有 | 未测 | 绘制未测 |
| 画笔 self_change_pen_shade、self_change_pen_size、self_change_pen_color_property | 旧版色度、粗细和颜色属性变化 | 有 | 未测 | 未测 |

此表不覆盖 AI、硬件、数据/云和其他扩展盒；由各负责人单独维护。自动回归不能证明编辑器保存重开、硬件权限或在线服务。

## 已知剩余范围与限制

- `mirror` 的 `cloneActor` 已支持自己和同场景角色；编辑器中克隆启动事件里直接克隆自身的禁用约束已在编译阶段实施，运行行为未测。
- `tellActor` 与 `syncTell` 均支持同场景其他角色，目标校验已覆盖 JS、JSON 编译和反编译；异步及同步运行行为未测。
- `broadcast`、`broadcastAndWait`、`onMessage` 支持动态表达式，`messageRef` 支持原生消息下拉影子；结构已验证，动态匹配与并发行为尚未运行测试。
- `selfAttribute` 的原有 API 只支持 `0`–`2`；其他属性可通过 `actorAttribute` 等接口处理，但不同原生积木形态不一定完整对应。
- 语法层仍为受限 JavaScript 子集；部分逻辑表达式和直接编写的原生循环/条件形式受限，不代表每种原生积木连接都可往返。
- `incompatible_block` 和 `incompatible_output_block` 是编辑器兼容占位，尚未实现；静态清单不能保证发现所有动态定义，也不能以源码出现类型字符串证明完整覆盖。
- 声音与 MIDI 资源选择器、旧版块、部分输入变形和绝大多数运行行为尚未用真实素材、保存重开、设备或服务验证；视频亦仅验证合成元数据的结构往返。
- 条件事件、屏幕事件、舞台对话、克隆序号和八种特效选项已在本地编辑器确认显示；循环跳出测试仅确认显示和启动，运行结果未能观测，不作为行为验证。
