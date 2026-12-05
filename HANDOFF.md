# 新对话交接

## 当前入口（2026-12-05）

以下历史记录保留当时状态，可能与现状不同；以 [README](README.md)、[使用指南](docs/使用指南.md)和各分类 API 文档为准。当前主入口为 `src/cli/javascript-source-cli.js`（Acorn 解析的 Kitten4 JavaScript 子集），支持多实体编译、扩展积木模块和 VS Code / Trae 图形扩展；`src/cli/cli.js` 是旧版小范围原型。源码应用替换目标实体整个工作区，不提供任意积木到 JavaScript 的反编译。JSON DSL 和低层原生工作区往返仍可用。

作品初始属性和变量/列表初值可通过 `src/cli/project-properties-cli.js` 或扩展管理，透明度用独立运行时启动积木而非已证实的编辑态属性。素材管理支持 PNG、PCM WAV、标准 MIDI 导入和现有视频引用复用，具体限制见 [素材管理](docs/project-assets-api.md)。扩展说明和安装包位于 [vscode-kitten4](vscode-kitten4/README.md)。

本次文档核验：`npm test` 为 208/208，`node --test vscode-kitten4/*.test.js` 为 16/16。JavaScript 编译、属性导出/应用和透明度 CLI 示例使用本机模板通过。AI、云、媒体播放和硬件并未全面运行验证，范围详见各审计文件。旧段落中针对当时版本的计数、功能局限和下一步不代表当前状态。

## 用户目标

从零建设独立工具，将文本代码转换为 Kitten Editor 中可查看、编辑、保存、重开和运行的积木。现阶段只做 Kitten，不考虑 KN。用户担心长期维护成本，希望参考已有代码转 Scratch 项目和本机 Kitten 编辑器资料，但不要参考或继承 `ts2kitten` 的设计。

目前已有实验性 JavaScript 子集和基于本机样本的作品生成器。已验证导入、修改、保存、重开以及隔离脚本后的重复移动；详见 research/editor-validation.md。

用户提供 `F:\NewSystem\Downloads\3D贪吃蛇.bcm4` 作为最终还原目标。新增工作区 JSON 导出/重建：该作品 20 个工作区完整往返后，整个 JSON 与原文件深度相等。重建文件在本地编辑器中打开，能进入游戏画面；云数据提示未登录且以本地形式运行，完整玩法和联网功能未验证。导出保存在 `output/snake-source`，重建文件在 `output/snake-rebuilt.bcm4`，它们均含用户作品数据。下一步需要设计高级可读源码的映射，优先处理自定义函数、表达式、变量、列表和画笔；当前 JSON 往返不是高级语言编译。

已增加 `src/cli/view-cli.js`，把工作区连接转换为按脚本、输入与执行顺序嵌套的只读视图，目标作品 20 个工作区共 1599 个积木全部覆盖，输出位于 `output/snake-view`。视图不能直接重建作品。

目前另有可编辑 JSON DSL 与双向源码编译器。目标作品的 20 个实体已逐一反编译、连续 scoped 回写并再次反编译，源码结构和原变量数据一致；`output/snake-all-scoped.bcm4` 已在本地编辑器导入并启动进入游戏。该验证不证明完整玩法或联网功能。可用 `node src/cli/source-roundtrip-cli.js <原作品.bcm4> <新作品.bcm4>` 复现，输出必须不存在。单实体导出及 `--scoped` 回写方式见 README。

scoped 模式保留未声明实体工作区和已有变量元数据；原有局部变量通过 `variableId` 和所属实体确定，不支持新增局部变量，修改已有变量初始值会报错。编译后的已声明工作区不保证保留积木 ID、位置和所有编辑器元数据；蛇的游离参数根块是显式保留的例外。下一步应在编辑器测试修改后的实际行为、保存重开、云数据及更多非目标作品的兼容性。

JavaScript 子集前端已统一到 Acorn 的 `src/compiler/javascript-source.js`，CLI 为 `src/cli/javascript-source-cli.js`，可输出 JSON 或 scoped 作品；输入代表指定实体完整工作区。支持函数、现有变量及局部变量 ID、顶层 let、新增全局变量、控制流、消息、场景及全局列表 API；精确语法见 README。真实目标示例 `fixtures/javascript-lists-scenes.js` 编译得到 `output/javascript-lists-scenes.bcm4`，已核对反编译和其他实体保留，尚未验证列表 `TYPE=first` 与 INDEX 在编辑器中的运行行为。

`src/cli/javascript-project-cli.js` 支持按清单连续编译多个实体；成功后通过同目录临时文件和硬链接发布，已有输出不会覆盖。`fixtures/snake-demo` 是独立于目标作品的两角色贪吃蛇原型，`output/snake-core-demo-v9.bcm4` 包含随机候选、食物避让、边界及自碰撞结束逻辑，已通过积木结构测试，部分运行路径已验证。食物候选区域满会结束，尚无完整胜负画面。本地运行时代码表明 stop 1 停止当前脚本，随机数整数端点闭区间，列表正数索引从 1 开始；全部删除存在不同 handler，演示改用重复删除第一项。2026-12-04 `output/runtime-check-isolated-v3.bcm4` 编辑器运行一次，清空后长度、第一项、随机值、独立脚本和停止后标记为 0、33、1、99、0；随机端点和其他边界未由该次实测证明。

同日 v7 在编辑器运行一次：初始分数/结束状态 0/0，随后出现绿色蛇身并达到 1/1，观察到一次吃食和结束路径；方向键、自碰撞、随机食物位置及重新开始尚未单独验证。

新增变量 ID 会写入模板 `variable_order`，消息会注册到实体所属场景的 `broadcasts`；缺少相关元数据时拒绝编译。`output/javascript-metadata-fixed.bcm4` 已在编辑器确认新增变量「演示计数」和消息「演示」名称正确显示，作品可启动到菜单，新增脚本完整行为尚未验证。独立键盘样本是 `output/javascript-sensor-isolated.bcm4`，基于 `test_simple.bcm4`，无需改动贪吃蛇。

## 已知本地资料

- Kitten4 编辑器镜像：`F:\NewSystem\Desktop\CodemaoSaver\mirror\kitten4\`
- 本地镜像说明：`F:\NewSystem\Desktop\CodemaoSaver\README_local_mirror.md`
- 编辑器分析：`F:\NewSystem\Desktop\CodemaoSaver\analysis\kitten4_system_analysis.md`
- 工程恢复分析：`F:\NewSystem\Desktop\CodemaoSaver\analysis\kitten4_recovery_path.md`
- Kitten 到 Scratch 转换项目：`F:\NewSystem\Desktop\CodemaoSaver\kitten2scratch\`
- Kitten4 样本：`F:\NewSystem\Desktop\CodemaoSaver\input\test_simple.bcm4`

已有分析指出 Kitten4 使用 Blockly 风格的工作区，并涉及编辑器数据 `block_data_json` 和运行数据 `compile_result`。这是调查线索，不应当视为已验证的完整格式规格。播放器、导出作品和编辑器保存作品可能包含不同的数据。

## 下一步

1. 对修改后的 JSON DSL 做编辑器内行为测试，并验证保存和重开。
2. 测试边界和其他作品，逐步扩展积木类型与可读源码能力。
3. 明确云服务和运行时验证条件，并记录未验证的行为。

保持用户现有资料不变；镜像和其他仓库仅用于研究与测试。外部源码和素材的复用、分发应依据实际授权和许可确认。
