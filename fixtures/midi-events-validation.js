onMidiNote('song', 60, () => { waitBeats(1); });
onMidiColumn('song', 2, () => { waitBeats(1); });
onStart(() => { playMidiColumns('song', 1); playMidiColumns('song', 2, 4); });
