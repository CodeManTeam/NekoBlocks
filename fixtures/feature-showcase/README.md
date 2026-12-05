# 星光贪吃蛇：功能综合示例

这是一个使用本仓库生成的 Kitten4 作品，基于 `fixtures/snake-demo` 原型扩展。打开 `output/feature-showcase-custom.bcm4`，点击开始，点击舞台使其获得焦点，再用方向键移动。开局两秒后开始移动；吃到食物得分并变长，碰到边界或自己结束。点击蛇头或食物可查看提示；吃到食物和游戏结束时会尝试播放音符。停止后再次点击开始可重置。

## 这个作品展示什么

- 启动、点击和广播事件；两个角色通过广播共享游戏状态。
- 全局变量、列表、算术、比较、随机数、循环与条件：记录蛇身、寻找食物并检测碰撞。
- 键盘侦测、角色移动与显示、画笔绘制、文字气泡和数字音符。
- 模板准备、添加列表和变量、设置变量监视器，以及多实体 JavaScript 项目编译。

`snake.js` 是蛇和游戏规则，`food.js` 是食物角色，`project.json` 指定编译的两个角色。源码是 Kitten4 的 JavaScript 子集，应用时会替换所选角色的整个积木工作区。可在编辑器选择角色查看和修改生成的积木。

## 重新生成

可从用户提供的兼容模板直接生成，不必固定角色 ID：

```powershell
node fixtures/feature-showcase/build-from-template.js '<你的模板.bcm4>' 'output\feature-showcase-new.bcm4'
```

此命令查找第一个有角色的屏幕，保留其中一个角色并复制一个角色，清除模板脚本和其他屏幕、角色，使用本示例的 PNG 替换当前造型及背景，再编译两个脚本；输入模板不被修改，输出不能已存在。它只清理静态检查没有引用的旧造型，不保证删除所有其他媒体或动态引用。模板必须包含有效屏幕、角色和造型；如删除时存在残留引用、造型被共享或示例变量名称冲突，会报错停止，请选择合适模板。它不会生成从零开始的通用空白作品，也不保证其他版本兼容。

需要 Node.js 和包含这两个角色 ID 的模板。本机可使用下列模板；其他模板须先调整准备脚本与项目清单中的角色 ID。输出文件必须不存在。

```powershell
node fixtures/feature-showcase/prepare-template.js 'F:\NewSystem\Desktop\CodemaoSaver\input\test_simple.bcm4' 'output\feature-showcase-template-new.bcm4'
node src/cli/javascript-project-cli.js 'output\feature-showcase-template-new.bcm4' fixtures/feature-showcase/project.json 'output\feature-showcase-new.bcm4'
```

准备脚本只修改输出副本：清空各实体脚本、移除蝙蝠角色、添加示例变量和列表，并导入 `assets/` 中的小蛇、果实和棋盘背景。请在 Kitten4 中打开生成文件；如果 `output` 文件不存在，可按上面命令重新生成。

## 范围和验证

生成文件已经通过多实体编译及全实体源码结构往返检查。本地插件代理的浏览器预览中，恢复嵌入图片的快照显示了蛇、果实和背景，自动启动后得分从 0 变为 1；该次未确认本作品方向键、碰撞、气泡或音符播放。独立按键样本在同一代理路径中确认 ↑ 键状态和方向变量变化。真实扩展宿主预览窗口及不同版本的兼容性仍需验证。AI、云数据、摄像头、物理及硬件等功能依赖服务、设备或额外素材，没有放进这个独立游戏；对应的隔离示例和验证状态见仓库 README 与 `fixtures`、`research`。结构往返和测试通过不等于实际运行全部验证。

