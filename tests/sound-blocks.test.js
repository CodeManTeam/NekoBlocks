const test = require('node:test');
const assert = require('node:assert/strict');
const {parseJavaScript} = require('../src/compiler/javascript-source');
const {compileSource} = require('../src/compiler/source-compiler');
const {decompileEntity} = require('../src/compiler/source-decompiler');
function project() { return {variable_order: [], broadcasts: {scene: []}, variables: {}, theatre: {actors: {actor: {scene:'scene', block_data_json: {blocks:{},connections:{},comments:{}}}}, scenes: {scene: {block_data_json:{blocks:{},connections:{},comments:{}}}}}}; }
test('sound controls and speech blocks compile and round trip',()=>{
  const p = project();
  const js = `onStart(() => { playSound("beep"); playSoundAndWait(1); stopSound("all"); setSoundProperty("volume", "all", 50); changeSoundProperty("rate", "decrease", "all", 10); speak("hello"); speakAndWait("world"); askAndRecord("answer"); playRecording(); setSpeechLanguage("chinese"); waitBeats(2); stopAllSounds(); });`;
  const source = parseJavaScript(p,'actors','actor',js);
  const compiled = compileSource(p,source,{scoped:true});
  assert.deepEqual(decompileEntity(compiled,'actors','actor'),source);
  assert.throws(()=>parseJavaScript(p,'actors','actor','onStart(() => { setSpeechLanguage("bad"); });'),/Invalid/);
  assert.throws(()=>parseJavaScript(p,'actors','actor','onStart(() => { playSound(); });'),/expects/);
});

test('blocks disabled inside warp are rejected even when nested', () => {
  const p = project();
  for (const js of ['onStart(() => { warp(() => { playSound("beep"); }); });', 'onStart(() => { warp(() => { repeat(1, () => { cameraOn(); }); }); });']) {
    const source = parseJavaScript(p,'actors','actor',js);
    assert.throws(() => compileSource(p,source,{scoped:true}), /cannot be used inside warp/);
  }
});

test('numeric MIDI notes retain both note and beat inputs',()=>{
 const p=project(),source=parseJavaScript(p,'actors','actor','onStart(() => { playNumberNote(60, 2); });');
 assert.deepEqual(decompileEntity(compileSource(p,source,{scoped:true}),'actors','actor'),source);
});

test('native note dropdowns preserve indices and reject invalid options',()=>{
 const p=project(),source=parseJavaScript(p,'actors','actor','onStart(() => { playNamedNote("0", 2); playNumberNote(midiNote("87"), 1); playNumberNote(diatonicNote("C4"), 1); });');
 assert.deepEqual(decompileEntity(compileSource(p,source,{scoped:true}),'actors','actor'),source);
 assert.throws(()=>parseJavaScript(p,'actors','actor','onStart(() => { playNamedNote("88", 1); });'),/note index/);
});

test('legacy sound blocks preserve resource fields and properties',()=>{
 const p=project();p.audio={beep:{}};
 const source=parseJavaScript(p,'actors','actor','onStart(() => { playLegacySound("beep"); playLegacySoundAndWait("beep"); setLegacySoundProperty("beep", "volume", 50); changeLegacySoundProperty("beep", "rate", -1); });');
 assert.deepEqual(decompileEntity(compileSource(p,source,{scoped:true}),'actors','actor'),source);
 assert.throws(()=>parseJavaScript(p,'actors','actor','onStart(() => { playLegacySound("missing"); });'),/Invalid/);
});

test('MIDI playback controls compile and round trip',()=>{
 const p=project(),source=parseJavaScript(p,'actors','actor','onStart(() => { playMidi("song"); playMidiAndWait("song"); stopMidi("song"); setMidiInstrument("piano", "song"); setMidiSpeed(120); });');
 assert.deepEqual(decompileEntity(compileSource(p,source,{scoped:true}),'actors','actor'),source);
 assert.throws(()=>parseJavaScript(p,'actors','actor','onStart(() => { setMidiInstrument("bad", "song"); });'),/Invalid/);
});

test('MIDI note and column event hats preserve two inputs and body',()=>{
 const p=project(),source=parseJavaScript(p,'actors','actor','onMidiNote("song",60,()=>{ waitBeats(1); }); onMidiColumn("song",2,()=>{});');
 assert.deepEqual(decompileEntity(compileSource(p,source,{scoped:true}),'actors','actor'),source);
});

test('MIDI column range preserves optional mutator input',()=>{
 const p=project(),source=parseJavaScript(p,'actors','actor','onStart(() => { playMidiColumns("song",1); playMidiColumns("song",2,4); });');
 assert.deepEqual(decompileEntity(compileSource(p,source,{scoped:true}),'actors','actor'),source);
});

test('MIDI column notes and beat values preserve dynamic input shapes',()=>{
 const p=project(),source=parseJavaScript(p,'actors','actor','onStart(() => { speak(midiColumnNotes("song",2)); speak(midiBeat("song")); });');
 assert.deepEqual(decompileEntity(compileSource(p,source,{scoped:true}),'actors','actor'),source);
});

test('native media selectors require existing resources and round trip',()=>{
 const p=project();p.audio={snd:{id:'snd',name:'beep'}};p.midimusic=[{id:'song',name:'song'}];
 const src=parseJavaScript(p,'actors','actor','onStart(() => { playSound(soundRef("snd")); stopSound(allSoundRef("all")); playMidi(midiRef("song")); stopMidi(allMidiRef("all")); }); onMidiNote(anyMidiRef("any"),60,()=>{});');
 assert.deepEqual(decompileEntity(compileSource(p,src,{scoped:true}),'actors','actor'),src);
 assert.throws(()=>parseJavaScript(p,'actors','actor','onStart(() => { playSound(soundRef("missing")); });'),/resource ID/);
});

test('MIDI selectors accept native ID and resource tuples',()=>{
 const p=project();p.midimusic=[['native-midi',{name:'Song'}]];
 const src=parseJavaScript(p,'actors','actor','onStart(() => { playMidi(midiRef("native-midi")); });');
 assert.deepEqual(decompileEntity(compileSource(p,src,{scoped:true}),'actors','actor'),src);
 assert.throws(()=>parseJavaScript(p,'actors','actor','onStart(() => { playMidi(midiRef("missing")); });'),/resource ID/);
});
