# 翻译与语音识别积木

`translateText(语言, 文本)`、`translatedText(语言, 文本)` 对应翻译语句和返回翻译结果的表达式。语言可选 `english`、`chinese`、`classical_chinese`、`french`、`spanish`、`japanese`。

`recognizeVoice(语言)`、`askVoice(语言, 提示)` 发起语音识别或语音询问；`voiceAnswer()` 读取识别结果。语音语言可选 `zh-hans`、`en`。

这些积木已通过结构往返和语言选项测试；`fixtures/language-validation.js` 生成的 `output/language-validation.bcm4` 已在本机编辑器确认五种积木显示与连接。网络服务、麦克风权限与实际识别结果尚未验证。
