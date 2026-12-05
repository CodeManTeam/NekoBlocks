let languageResult = 0;
onStart(() => {
  translateText('english', '你好');
  languageResult = translatedText('japanese', '你好');
  recognizeVoice('zh-hans');
  askVoice('en', 'What is your name?');
  languageResult = voiceAnswer();
});
