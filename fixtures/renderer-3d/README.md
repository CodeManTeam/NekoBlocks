# 交互式 3D 线框渲染器

在 Kitten4 中打开 `output/renderer-3d-lit.bcm4`，点击开始并点击舞台获得焦点。鼠标拖动旋转，松开后有惯性；1、2、3 切换立方体、八面体和金字塔，上下方向键缩放，空格切换自动旋转，R 重置视角。

绘制每帧将三角形顶点绕两个轴旋转，做透视投影；根据面的法线剔除朝后的面，并用法线与固定光照方向的点积选择三档线条颜色。模型是凸多面体，因此背面剔除能去掉其背面边线；这里的判断使用法线的视线方向分量，是近似计算。它不是填充面片或深度缓冲渲染器：没有实体面、阴影、任意几何体间的遮挡、纹理或逐像素光照，三角形的对角线也会显示。

作品的深色背景作为 data URL 嵌入；此前播放器曾出现图片加载失败，原因尚未确认。如果背景无法显示，可以尝试在项目目录启动 `node fixtures/renderer-3d/serve-background.js`，保持窗口打开，再打开 `output/renderer-3d-local.bcm4`。本地服务只在这台电脑上有效，播放器兼容性尚未确认。

重新构建（输出路径须不存在）：

```powershell
node fixtures/renderer-3d/prepare-template.js 'F:\NewSystem\Desktop\CodemaoSaver\input\test_simple.bcm4' output/renderer-template-new.bcm4
node src/cli/javascript-project-cli.js output/renderer-template-new.bcm4 fixtures/renderer-3d/project.json output/renderer-new.bcm4
node fixtures/renderer-3d/local-background.js output/renderer-new.bcm4 output/renderer-local-new.bcm4
```

这个版本已完成编译和实体结构往返检查，尚未在编辑器或播放器里实测交互、绘制性能、法线方向和图片加载。已有交互立方体示例的拖拽和惯性曾在本机编辑器验证，但不能代替对本版本的运行检查。
