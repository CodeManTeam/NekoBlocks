# 旋转立方体示例

该示例用 Kitten4 画笔绘制 12 条边，先绕 Y 轴旋转并绕 X 轴倾斜，再做透视投影。点击编辑器的开始按钮后，线框应自动旋转；在舞台上按住鼠标时反向旋转，松开后恢复。停止后可重新开始。

使用本机 `test_simple.bcm4` 模板，运行以下命令生成两个新文件：

```powershell
node fixtures/cube-demo/prepare-template.js 'F:\NewSystem\Desktop\CodemaoSaver\input\test_simple.bcm4' 'output\cube-template-v2.bcm4'
node src/cli/javascript-project-cli.js 'output\cube-template-v2.bcm4' fixtures/cube-demo/project.json 'output\cube-demo-v2.bcm4'
```

在 Kitten4 编辑器打开 `output/cube-demo-v2.bcm4` 并点击开始。模板准备脚本会在新副本中清除原有脚本、移除无关角色并隐藏画笔角色和变量；输出路径必须不存在。源码中的 `75` 是半边长，`3` 是每帧旋转角度，`0.04` 是帧间等待秒数。画笔、函数参数、鼠标输入、三角函数和 warp 的实际运行效果取决于目标编辑器，需要在编辑器中检查。
