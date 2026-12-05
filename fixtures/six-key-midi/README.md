# 六键音游 · 巴赫前奏曲

在 Kitten4 中打开 `six-key-midi-v2.bcm4`，点击开始，再点击舞台以获取键盘焦点。使用 **D F G H J K** 对应六条轨道；音符落到青色横线时按下对应键。每个命中得 100 分并增加连击，漏掉会清空连击。约 2.5 秒后开始播放，曲目截取前 22 秒；停止后重新开始可以重玩。

这是实验性原生积木作品：音符由画笔绘制，计时器和 MIDI 并行运行；谱面根据同一 MIDI 的音符起始时间自动抽样生成，最密间隔约 0.22 秒，音高映射到六条轨道。判定窗口为 ±0.19 秒。采样会省略部分伴奏音符，谱面不是全部原曲音符。

## 音乐来源和使用范围

巴赫《平均律钢琴曲集》第一册 BWV 846 前奏曲。MIDI 下载自 [ClassicalPianoMIDI-dataset](https://github.com/cheriell/ClassicalPianoMIDI-dataset/blob/main/midis/Bach/bach_846.mid)，该数据集来自 piano-midi.de，其 [COPYRIGHT](https://github.com/cheriell/ClassicalPianoMIDI-dataset/blob/main/COPYRIGHT) 将此版本限定为学习与研究用途。巴赫的曲谱和本 MIDI 文件的具体使用权应分开判断；公开发布或商用前请确认 MIDI 文件的授权或替换为有适当授权的版本。

## 重新构建

在仓库根目录执行 `node fixtures/six-key-midi/build.js <不存在的输出文件.bcm4>`。构建脚本从 `assets/bach_846.mid` 生成截取的 MIDI、谱面、work.json 和 Kitten 源码，然后导入 MIDI 并编译。输出路径必须不存在。默认输出为本目录的 `six-key-midi.bcm4`。需要安装仓库的 npm 依赖与 Node.js。

已完成构建和全部实体的源码结构往返；尚未在 Kitten4 播放器实测 MIDI 播放、计时同步、按键和素材显示。新建作品、MIDI 播放和数据 URL 图片均属于本工具文档中尚需运行验证的功能；运行性能及音画同步可能因播放器而异。

## v2 性能调整

每帧只处理当前附近最多 12 个音符，使用一步执行完成清屏和绘制，并在发起 MIDI 播放时记录计时器偏移，减少绘制闪烁与启动调度误差。MIDI 引擎启动延迟、音频缓冲以及播放器对 MIDI 变速的处理仍可能导致偏移；这些调整尚未在播放器中实测，不能保证完全同步。
