# NEON ORBIT · 星际能量航线

一艘飞船驶入霓虹航道：收集能量核心，留下越来越长的轨迹，挑战不断上升的航速。这是基于仓库 `feature-showcase` 贪吃蛇逻辑扩展的双角色 Kitten4 作品，包含独立绘制的舞台与角色素材。

## 开始游戏

用 Kitten4 的「文件 → 打开电脑文件」打开 `output/neon-orbit.bcm4`，点击开始并点击舞台，使其获得键盘焦点。飞船等待两秒后出发；使用方向键转向。收集黄色能量核心得分并增长轨迹，撞到边界或自己的轨迹即结束；每得 5 分航速提高一次。点击飞船或能量核心可查看提示。停止并重新开始可重置游戏。

## 展示的功能

- 多角色编译、启动 / 点击 / 广播事件，角色之间共享变量与消息。
- 全局变量与列表记录位置、分数及轨迹；循环、条件、算术、取余和随机数驱动游戏。
- 按键侦测、角色移动与显示、画笔绘制轨迹、气泡提示和数字音符。
- 模板复制与清理、角色创建、图片素材替换、变量监视器以及全实体结构往返。

代码是 Kitten4 JavaScript 子集，而非可直接执行的通用 JavaScript。飞船逻辑见 `snake.js`，能量核心逻辑见 `food.js`；可以在编辑器中查看、修改编译出的积木。构建脚本会在内存中的模板副本上清空原有脚本并移除多余角色和屏幕，**请使用兼容模板的副本**。

## 重新生成

需要 Node.js 和一个包含有效屏幕、角色及造型的 `.bcm4` 模板。输出文件必须不存在：

```powershell
node fixtures/neon-orbit/build-from-template.js '<模板.bcm4>' 'output/neon-orbit-new.bcm4'
node src/cli/source-roundtrip-cli.js 'output/neon-orbit-new.bcm4' 'output/neon-orbit-roundtrip.bcm4'
```

素材已经包含在 `assets/`；如需重新绘制，安装 Python Pillow 后运行 `python fixtures/neon-orbit/generate-assets.py`。模板存在同名示例变量、删除后仍有引用或共享造型等情况时，构建可能停止，请换用合适的模板。

## 验证范围

本作品已完成编译和全实体源码结构往返；实际按键、加速、音符和碰撞仍需在目标 Kitten4 编辑器中验证。AI、云数据、摄像头和硬件等依赖外部服务或设备的功能未加入游戏；它们各自的样本与验证状态见仓库文档。
