'use strict';

const { Midi } = require('@tonejs/midi');

// Kitten stores the parsed MIDI, not the original file. Limit the input before
// handing it to the parser so malformed chunk sizes cannot consume memory.
function parseMidiDataUrl(dataUrl, name) {
  if (typeof dataUrl !== 'string' || !/^data:(?:audio\/midi|audio\/mid|application\/x-midi|application\/octet-stream);base64,[A-Za-z0-9+/]+={0,2}$/.test(dataUrl)) throw new Error('MIDI must be a base64 MIDI data URL');
  const encoded = dataUrl.slice(dataUrl.indexOf(',') + 1);
  if (encoded.length > 2_800_000 || encoded.length % 4) throw new Error('MIDI is too large or has invalid base64');
  const bytes = Buffer.from(encoded, 'base64');
  if (bytes.toString('base64') !== encoded || bytes.length < 14 || bytes.toString('ascii', 0, 4) !== 'MThd' || bytes.readUInt32BE(4) !== 6) throw new Error('Invalid MIDI header');
  const format = bytes.readUInt16BE(8), tracks = bytes.readUInt16BE(10), division = bytes.readUInt16BE(12);
  if (format > 1 || !tracks || tracks > 128 || (format === 0 && tracks !== 1) || !division || division & 0x8000) throw new Error('Unsupported MIDI format, track count or time division');
  let position = 14;
  for (let i = 0; i < tracks; i++) {
    if (position + 8 > bytes.length || bytes.toString('ascii', position, position + 4) !== 'MTrk') throw new Error('Invalid MIDI track header');
    const length = bytes.readUInt32BE(position + 4);
    position += 8;
    if (length < 4 || length > bytes.length - position) throw new Error('Invalid MIDI track length');
    if (!bytes.subarray(position + length - 3, position + length).equals(Buffer.from([0xff, 0x2f, 0]))) throw new Error('MIDI track must end with end-of-track event');
    position += length;
  }
  if (position !== bytes.length) throw new Error('Unexpected data after MIDI tracks');
  let data;
  try { data = new Midi(bytes).toJSON(); } catch (error) { throw new Error(`Invalid MIDI data: ${error.message}`); }
  let noteCount = 0;
  for (const track of data.tracks) { delete track.endOfTrackTicks; noteCount += track.notes.length; }
  if (noteCount > 50_000) throw new Error('MIDI has too many notes');
  function finite(value) {
    if (typeof value === 'number' && !Number.isFinite(value)) return false;
    return !value || typeof value !== 'object' || Object.values(value).every(finite);
  }
  if (!finite(data)) throw new Error('MIDI contains invalid timing or values');
  data.header.name = name;
  return data;
}

module.exports = { parseMidiDataUrl };
