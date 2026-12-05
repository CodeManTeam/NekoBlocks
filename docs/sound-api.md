# 声音与语音积木（实验）

语句：`playSound(audio)`、`playSoundAndWait(audio)`、`stopSound(audio)`、`setSoundProperty(property, audio, value)`、`changeSoundProperty(property, direction, audio, value)`、`stopAllSounds()`。声音参数是 Kitten 声音名称或编号表达式；选择器和实际素材匹配规则尚待编辑器及运行验证。`property` 为 `volume` 或 `rate`，`direction` 为 `increase` 或 `decrease`。

语音：`speak(text)`、`speakAndWait(text)`、`askAndRecord(text)`、`playRecording()`、`setSpeechLanguage(language)`；语言为 `english`、`chinese`、`french`、`spanish`、`japanese`。`waitBeats(beats)` 等待节拍。`playSound`、`stopSound`、`speak`、`playRecording`、`stopAllSounds` 在编辑器声明不能放在一步执行内，编译器会拒绝。

已验证源码编译/反编译往返，2026-12-05 在本机 Kitten4 中确认播放、音量/音速、朗读、语种及等待节拍积木显示并连接；声音素材、播放、设备与在线语音服务尚未实测。声音盒其他积木仍需适配。

新建项目可以通过 [`work.json` 声明 MIDI 素材](work-json.md#midi-素材)，并在源码中用 `midiRef("素材ID")` 引用。此功能验证了导入和编译，尚不保证播放、事件或音画同步的运行行为。

MIDI：`playNumberNote(note, beats)` 按数字音符播放；`playMidi(music)`、`playMidiAndWait(music)`、`stopMidi(music)` 操作作品内 MIDI；`setMidiInstrument(instrument, music)` 的选项为 `electric`、`piano`、`guitar`、`game`、`dream`、`joker`，`setMidiSpeed(speed)` 设置速率。`onMidiNote(music, note, () => {...})`、`onMidiColumn(music, column, () => {...})` 是事件；`playMidiColumns(music, from[, to])` 播放单列或范围。编辑器已确认各积木显示及连接，MIDI 资源匹配与播放、事件触发尚未实测。

`midiColumnNotes(music, index)` 和 `midiBeat(music)` 读取列音符和节拍。原生资源下拉积木可用 `soundRef(id)`、`allSoundRef(id)`、`midiRef(id)`、`anyMidiRef(id)`、`allMidiRef(id)` 表示；ID 须存在于作品元数据，另外 `allSoundRef("all")`、`allMidiRef("all")` 和 `anyMidiRef("any")` 支持对应的特殊选项。这些选择器已做结构往返测试，编辑器保存重开及真实资源运行仍待验证。

`midiNote(index)` 和 `playNamedNote(index, beats)` 使用原生音符下拉选项，`index` 是 `"0"` 至 `"87"` 的字符串，对应 A0 至 C8；这两种积木目前仅验证了结构往返。

`diatonicNote(note)` 表示 MIDI 事件使用的自然音下拉影子，允许 C3 至 C6 的 22 个自然音选项，已验证结构往返。

旧版声音积木可用 `playLegacySound(id)`、`playLegacySoundAndWait(id)`、`setLegacySoundProperty(id, property, value)` 和 `changeLegacySoundProperty(id, property, value)` 保留原生字段；ID 须存在于作品音频元数据，也可为编辑器空资源占位值 `"nothing"`。旧版积木目前仅验证结构往返。
