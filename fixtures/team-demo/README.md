# 双角色协作：信标捕获

启动后点击舞台，再用方向键移动控制台角色，靠近信标后按空格捕获。命中后信标移动到随机位置，积分增加；连续命中三次触发额外广播，未命中会显示提示。回合记录列表保存每次结果：1 表示命中，0 表示未命中。重新点击开始重置记录。

## 从源码看语言特性

- `project.json`：指定两个角色各自的脚本，多实体顺序编译。
- `pilot.js`：`onStart` 启动事件、`forever` 循环、`if/else` 和 `&&` 条件、`keyPressed` 键盘侦测，以及 `wait` 控制采样速度。
- `function 移动光标()`：定义并调用角色自己的函数；函数中更改共享坐标并移动角色。
- `积分`、`目标X`、`目标Y`、`连击` 等全局变量：两个角色共享数据。命中判定使用 `mathUnary('ABS', ...)`、比较、算术和随机数。
- `clearList` / `appendList`：使用模板准备脚本创建的全局列表记录每次操作。可在编辑器的列表面板查看“回合记录”。
- `broadcastAndWait('布置信标')` 与 `onMessage('布置信标')`：控制台先更新共享目标坐标，再通知信标移动；等待接收脚本完成。
- `broadcast('未命中')`：发送不等待的提示；`broadcast('三连击')` 展示一个事件触发另一个角色的反馈。
- `onClick`、`sayFor` 和 `playNumberNote`：点击提示、对话和音符反馈。

`broadcastAndWait('命中')` 会等待信标的音符和对话脚本结束，之后控制台才生成下一个位置；这是同步协作的可观察例子。每个事件和函数最终都会生成可编辑的 Kitten4 积木。源文件是受限 JavaScript 子集，不能当作任意 JavaScript 执行。

## 打开与重建

先尝试打开 `output/team-demo-v2.bcm4`。此前当前播放器曾无法加载嵌入图片；如果再次遇到，可在项目根目录运行 `node fixtures/feature-showcase/serve-assets.js` 并保持窗口打开，再试 `output/team-demo-local.bcm4`。本机服务只在这台机器上有效，也尚未确认该播放器是否支持。

```powershell
node fixtures/team-demo/prepare-template.js 'F:\NewSystem\Desktop\CodemaoSaver\input\test_simple.bcm4' output/team-template-new.bcm4
node src/cli/javascript-project-cli.js output/team-template-new.bcm4 fixtures/team-demo/project.json output/team-new.bcm4
node fixtures/team-demo/local-assets.js output/team-new.bcm4 output/team-local-new.bcm4
```

输出路径必须不存在。模板准备会在新副本清除脚本、删除多余角色并创建变量、列表和图片；不要用它覆盖原作品。示例已通过编译和全实体结构往返，尚未在目标播放器实际验证；图片加载、键盘焦点、消息等待、音符和对话均需要运行检查。
