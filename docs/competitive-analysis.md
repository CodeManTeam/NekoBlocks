# 竞品基线：NekoC

查看日期：2026-12-05。以下 NekoC 内容是其官方公开资料的自述，并非本项目独立复测。版本和验证样例的范围以原文为准；本项目判断依据仓库实现、测试与审计记录。两者的扩展名不同，不能仅改扩展名推断兼容。

来源：[NekoC README](https://github.com/NekoX-Lab/NekoC)；[Kitten 4 支持](https://github.com/NekoX-Lab/NekoC/blob/main/docs/kitten4.md)；[Web Studio](https://github.com/NekoX-Lab/NekoC/blob/main/docs/web-studio.md)。本项目：[work.json](work-json.md)、[JavaScript API](javascript-api.md)、[扩展](../vscode-kitten4/README.md)、[审计](../research/standard-block-audit.md)。

| 能力 | NekoC 已确认情况 | 本项目已确认情况 | 差距与机会 | 来源和验证状态 |
| -- | -- | -- | -- | -- |
| 目标与格式 | 官方列出 Kitten N `.bcmkn` 和 Kitten 4 原生 `.bcm`，K4 接受 version 25 | Kitten 4 `.bcm4` JSON；支持模板和无模板构建 | 聚焦 Kitten 4 的可靠工作流；不同格式与版本需分别验证 | 两方 README、NekoC K4 文档；格式生成有记录，互换待验证 |
| 输入语言 | TypeScript 前端；有检查、类型和目标限制；npm K4 检查仍输出 `.bcmkn` | 受限 JavaScript、部分 OOP 降级；不是任意 JS | 改善高频语义、诊断和文档 | 双方 API/README；逐项语义对照待验证 |
| 原生积木 | 原生 CLI 输出 K4 `.bcm`；K4 未映射积木报错，部分设备和语义受限 | 编译为原生积木，结构和连接有测试 | 按实际使用频率建立编辑器与运行证据 | NekoC K4 文档、项目审计；不能以数量代替行为验证 |
| 导入与反编译 | Studio 导入 K4 并保留未知字段；README 的 TS 反编译命令明确针对 `.bcmkn`，K4 转 TS 待验证 | 模板作品可定向应用；JSON DSL 反编译与低层工作区导出，不支持任意积木转 JS | 安全影响预览、保真和可恢复操作 | 双方文档；任意作品保真待验证 |
| 编辑和预览 | Web Studio 提供积木编辑、VM、导出及播放器；独立 IDE 已暂取消 | 扩展可管理作品、预览与导出，依赖本机编辑器服务；本次 Web 仅示例源码构建 | 持久化项目与诊断优先，预览需验证语义 | 双方 README、Studio 文档；不是所有作品可执行 |
| 素材与调试 | Studio 文档描述造型资源诊断、日志、性能及 VM；完整素材管理范围待验证 | 扩展有角色、造型及项目管理；本次示例为内置占位图 | 可移植素材与明确资源诊断 | 双方文档；真实素材及播放待验证 |
| 兼容性和成熟度 | 官方记录 K4 4.11.20 特定样例导入与运行；Studio 编辑后导出仅导入检查；仍称实验性 | 自动结构测试与部分扩展代理验证；新建作品图片和播放器尚未验证 | 建立可重现版本化的分层验收 | NekoC K4 文档、本项目扩展与 work.json 文档；不代表全面兼容 |

验证分层：数据解析/生成、编辑器显示、修改保存后重开、播放器真实行为是四个不同结论。NekoC 官方记录只证明其指定样例及版本；本次生成的作品尚未完成后三层人工验收。发布平台功能、完整 K4 反编译和双方全面性能比较均待验证。
