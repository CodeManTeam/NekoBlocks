onCondition(mouseDown(), () => { stageDialog("__self", "你好"); playNamedNote("39", 1); shake(cloneIndex()); });
onGroupActivated(() => { playNumberNote(midiNote("39"), 1); });
