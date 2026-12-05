# 交互式 3D 立方体

独立 Kitten4 测试作品：用画笔绘制透视线框立方体，鼠标在舞台按下并拖动可绕两个轴旋转，松开后继续转动并逐渐减速。点击开始重置角度和速度。

直接在 Kitten4 中打开 `output/interactive-cube.bcm4`，点击开始，按住舞台拖动。建议释放前保持拖动；如果松手前鼠标停住，惯性速度会减小。

重新构建（输出路径必须不存在）：

```powershell
node fixtures/interactive-cube/prepare-template.js 'F:\NewSystem\Desktop\CodemaoSaver\input\test_simple.bcm4' 'output\interactive-cube-template-new.bcm4'
node src/cli/javascript-project-cli.js 'output\interactive-cube-template-new.bcm4' fixtures/interactive-cube/project.json 'output\interactive-cube-new.bcm4'
```

源码 `cube.js` 编译成可编辑积木；`mouseX()` 和 `mouseY()` 对应原生 `get_mouse_info`。投影、画笔和速度衰减均在作品内执行。模板准备脚本在副本中清除原有脚本及无关角色。

2026-12-05 使用本机 Kitten4 镜像打开并运行生成作品：可见 12 边线框，鼠标坐标积木正常显示，拖拽后姿态改变，松手后连续画面中的姿态继续改变。该次验证未覆盖所有输入设备或编辑器版本。
