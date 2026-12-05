onStart(() => {
  playSound('beep');
  playSoundAndWait(1);
  setSoundProperty('volume', 'all', 50);
  changeSoundProperty('rate', 'decrease', 'all', 10);
  speak('hello');
  speakAndWait('world');
  setSpeechLanguage('chinese');
  waitBeats(2);
  stopAllSounds();
});
