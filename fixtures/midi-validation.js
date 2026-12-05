onStart(() => {
  playNumberNote(60, 2);
  playMidi('song');
  playMidiAndWait('song');
  stopMidi('song');
  setMidiInstrument('piano', 'song');
  setMidiSpeed(120);
});
