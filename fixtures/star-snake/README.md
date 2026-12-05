# 星光贪吃蛇：功能综合示例

这是一个使用本仓库生成的 Kitten4 作品，基于 `fixtures/snake-demo` 原型扩展。打开 `output/feature-showcase-custom.bcm4`，点击开始，点击舞台使其获得焦点，再用方向键移动。开局两秒后开始移动；吃到食物得分并变长，碰到边界或自己结束。点击蛇头或食物可查看提示；吃到食物和游戏结束时会尝试播放音符。停止后再次点击开始可重置。

## 这个作品展示什么

- 启动、点击和广播事件；两个角色通过广播共享游戏状态。
- 全局变量、列表、算术、比较、随机数、循环与条件：记录蛇身、寻找食物并检测碰撞。
- 键盘侦测、角色移动与显示、画笔绘制、文字气泡和数字音符。
- 模板准备、添加列表和变量、设置变量监视器，以及多实体 JavaScript 项目编译。

`snake.js` 是蛇和游戏规则，`food.js` 是食物角色，`project.json` 指定编译的两个角色。源码是 Kitten4 的 JavaScript 子集，应用时会替换所选角色的整个积木工作区。可在编辑器选择角色查看和修改生成的积木。

## 重新生成

需要 Node.js 和包含这两个角色 ID 的模板。本机可使用下列模板；其他模板须先调整准备脚本与项目清单中的角色 ID。输出文件必须不存在。

```powershell
node fixtures/feature-showcase/prepare-template.js 'F:\NewSystem\Desktop\CodemaoSaver\input\test_simple.bcm4' 'output\feature-showcase-template-new.bcm4'
node src/cli/javascript-project-cli.js 'output\feature-showcase-template-new.bcm4' fixtures/feature-showcase/project.json 'output\feature-showcase-new.bcm4'
```

准备脚本只修改输出副本：清空各实体脚本、移除蝙蝠角色、添加示例变量和列表，并导入 `assets/` 中的小蛇、果实和棋盘背景。请在 Kitten4 中打开生成文件；如果 `output` 文件不存在，可按上面命令重新生成。

## 范围和验证

生成文件已经通过多实体编译及全实体源码结构往返检查；仓库的 208 项自动测试通过。本次未在编辑器实际运行这个新版本，因此按键焦点、碰撞、气泡和音符播放需要在目标编辑器验证。AI、云数据、摄像头、物理及硬件等功能依赖服务、设备或额外素材，没有放进这个独立游戏；对应的隔离示例和验证状态见仓库 README 与 `fixtures`、`research`。结构往返和测试通过不等于实际运行全部验证。

