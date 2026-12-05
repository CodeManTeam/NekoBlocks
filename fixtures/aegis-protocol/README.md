# AEGIS PROTOCOL · 星环防线

独立设计的鼠标防御游戏：三种入侵者从空间站周围随机出现，点击它们进行拦截，漏掉则护盾减少。护盾初始为 12，守住 45 秒获胜；倒计时低于 31 秒和 16 秒时，威胁等级分别提升到 2 和 3，入侵者的停留时间随之缩短。开始后点击舞台并直接点击目标；结束后停止并重新开始。

本作品的脚本、素材和构建脚本为本作品单独编写。`director.js` 控制任务、胜负和显示；`intruder-1.js` 至 `intruder-3.js` 是三个并行的敌人角色，分别使用独立的命中状态；`generate-assets.py` 绘制舞台和四个角色造型。

## 重新构建

需要 Node.js 和至少含一个屏幕、角色及其造型的兼容 `.bcm4` 模板。构建操作修改内存中的副本，移除其他角色和屏幕并清空脚本；输出必须不存在。模板可能因残留引用、共享造型或同名变量不兼容而被拒绝。

```powershell
node fixtures/aegis-protocol/build.js '<模板.bcm4>' 'output/aegis-new.bcm4'
node src/cli/source-roundtrip-cli.js 'output/aegis-new.bcm4' 'output/aegis-roundtrip.bcm4'
```

`assets` 中已包含所需 PNG。重新绘制素材需要 Python 和 Pillow：`python fixtures/aegis-protocol/generate-assets.py`。

展示功能包括多角色编译、点击与广播事件、共享变量、随机位置、条件与循环、角色显示和缩放、数字音符以及变量监视器。AI、云数据、摄像头和硬件等需要额外服务或设备的功能不属于此作品。

作品已完成多实体编译和五个实体的结构往返验证；尚未在 Kitten4 中实际验证鼠标、计时、并发事件、声音和完整胜负流程。结构检查不能替代实际游玩。
