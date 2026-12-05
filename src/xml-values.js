function validCodePoint(code) {
  return [9, 10, 13].includes(code) || (code >= 0x20 && code <= 0xd7ff) || (code >= 0xe000 && code <= 0xfffd) || (code >= 0x10000 && code <= 0x10ffff);
}
function escapeXml(value) {
  if (typeof value !== 'string' || [...value].some(character => !validCodePoint(character.codePointAt(0)))) throw new Error('Invalid XML text');
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/\t/g, '&#9;').replace(/\n/g, '&#10;').replace(/\r/g, '&#13;');
}

function unescapeXml(value) {
  if (/&(?!amp;|lt;|gt;|quot;|apos;|#(?:x[0-9a-fA-F]+|[0-9]+);)/.test(value)) throw new Error('Invalid XML entity');
  return value.replace(/&([^;]*);/g, (match, entity) => {
    const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
    if (Object.hasOwn(named, entity)) return named[entity];
    const matchNumber = /^#(?:x([0-9a-f]+)|(\d+))$/i.exec(entity);
    if (matchNumber) {
      const code = parseInt(matchNumber[1] || matchNumber[2], matchNumber[1] ? 16 : 10);
      if (validCodePoint(code)) return String.fromCodePoint(code);
    }
    throw new Error(`Invalid XML entity ${match}`);
  });
}
module.exports = { escapeXml, unescapeXml };
