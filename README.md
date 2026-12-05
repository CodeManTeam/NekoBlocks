# Code to Kitten

使用受限 JavaScript 编写 Kitten4 角色或场景脚本，将其编译成可在 Kitten4 编辑器中查看和修改的原生积木；也可管理作品属性、变量、角色和素材。

项目处于实验阶段，输入是 **Kitten4 专用 JavaScript 子集**，不是运行任意 JavaScript 的环境。可以从 `work.json` 创建作品，也可以使用已有 `.bcm4` 模板。源码应用会替换选中角色或场景的**整个积木工作区**；使用副本，并在编辑器中检查。结构往返、积木显示和真实运行是不同的验证层次；AI 服务、云数据、硬件和部分媒体行为还没有全面验证。

## 快速开始

推荐从 [`work.json` 项目完整教程](docs/trae-project-guide.md) 开始：安装 Trae 扩展和工具依赖，创建项目，编辑角色脚本，预览并导出作品。

在工具目录执行以下命令可创建项目：

```powershell
npm install
node src/cli/work-project-cli.js init MyProject
```

在 Trae 打开生成的项目目录，配置扩展的 `kitten4.toolkitPath` 指向本工具目录。编辑并保存 `work.json` 和脚本后，可以在扩展中预览和导出。新建作品和图片的实际编辑器兼容性仍在验证。

## 文档导航

- [Trae 项目完整教程](docs/trae-project-guide.md)：创建项目、编辑角色、预览、管理配置和导出。
- [已有作品使用指南](docs/使用指南.md)：模板编译、属性编辑和资源管理。
- [VS Code 扩展](vscode-kitten4/README.md)：安装 VSIX、命令、角色和舞台管理、补全及撤销。
- [性能与调试指南](docs/performance-and-debugging.md) · [API 验证状态索引](docs/api-validation.md)。
- [JavaScript 子集 API](docs/javascript-api.md)：事件、表达式、控制、角色、列表及源码约束。
- [标准积木](docs/standard-block-api.md) · [数据与侦测](docs/data-blocks-api.md) · [声音与 MIDI](docs/sound-api.md) · [AI](docs/ai-extension-api.md)。
- [作品初始属性和透明度](docs/project-properties.md) · [角色、场景与素材 API](docs/project-assets-api.md)。
- [可选 CDN 图片上传（实验）](docs/cdn-upload.md)：多实体编译可显式请求上传；目前只通过模拟测试，真实服务及账号权限尚未验证。
- 扩展盒：[物理](docs/physics-api.md)、[移动设备](docs/mobile-api.md)、[语言](docs/language-api.md)、[Arduino](docs/arduino-api.md)、[micro:bit](docs/microbit-api.md)、[WeeeMake](docs/weeemake-api.md)、[海龟](docs/wood-api.md)。
- [积木覆盖审计](research/standard-block-audit.md)、[数据积木审计](research/data-block-coverage.md)、[AI 审计](research/ai-coverage.md)、[硬件和物理审计](research/hardware-physics-coverage.md)：查看各项是否经过结构、编辑器或运行验证。
- [架构](docs/architecture.md)与[作品格式草案](docs/project-format.md)保留设计背景；草案不是完整 API 规范。

## 其他命令

```powershell
# 把一个实体转换为 JSON DSL，再以原作品为模板写入新作品
node src/cli/source-decompile-cli.js '<原作品.bcm4>' actors '<角色ID>' '<新源码.json>'
node src/cli/source-compile-cli.js '<原作品.bcm4>' '<源码.json>' '<新作品.bcm4>' --scoped

# 多个实体使用项目清单编译；清单示例见 fixtures/snake-demo/project.json
node src/cli/javascript-project-cli.js '<模板.bcm4>' '<项目.json>' '<新作品.bcm4>'

# 低层原生工作区导出与重建
node src/cli/workspace-cli.js export '<原作品.bcm4>' '<不存在的目录>'
node src/cli/workspace-cli.js build '<原作品.bcm4>' '<导出目录>' '<新作品.bcm4>'
```

JSON DSL 反编译与 JavaScript 前端是不同入口：工具不提供把任意现有积木自动反编译为 JavaScript 的功能。源码级重建会重新生成工作区，积木 ID、位置和部分编辑器元数据可能改变；原生工作区导出用于低层保真处理。

## 验证和限制

`npm test` 检查编译、反编译、校验及管理工具；扩展专项测试在项目根目录运行 `node --test vscode-kitten4/*.test.js`。测试通过不能证明所有参数组合、编辑器版本、外部服务或硬件都可用。尽量使用可恢复的作品副本，检查角色、素材及脚本后再保存。

本地样本和 `output/` 中的文件可能依赖本机路径、第三方资源地址、设备或账号；它们不是项目随处可用的安装资源。视频从其他作品复制时继续引用来源 CDN。对于透明度，目前提供独立的运行时启动积木，不能视为编辑态持久化属性；其执行顺序可能与其他启动脚本互相影响。
## 无模板创建作品

可用 [`work.json`](docs/work-json.md) 创建场景、角色和初始数据并编译源码，无需提供已有 `.bcm4`。新建作品的编辑器和播放器兼容性尚未实测。

## 本地 Web 示例

运行 `npm install`，再运行 `npm run web` 并打开 `http://127.0.0.1:4174`。浏览示例场景与角色，编辑脚本，构建并下载新作品。修改仅在页面内存中，刷新会丢失；新建作品的编辑器与播放器兼容性需人工验收。见 [Web 架构及验收](docs/web-architecture.md)、[产品路线图](docs/product-roadmap.md) 和 [竞品基线](docs/competitive-analysis.md)。
