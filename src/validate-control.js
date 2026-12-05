'use strict';
// A break is meaningful only in a loop in the same executing script.
function validateControl(program) {
  function walk(body, inLoop = false, inCloneEvent = false, entityId = '') {
    if (!Array.isArray(body)) return;
    for (const node of body) {
      if (!node || typeof node !== 'object') continue;
      if (node.type === 'breakLoop' && !inLoop) throw new Error('breakLoop must be inside a loop in the same script');
      if (inCloneEvent && node.type==='mirror' && (node.actorId==='__self'||node.actorId===entityId)) throw new Error('A clone start event cannot clone itself');
      if (['repeat', 'forever', 'repeatUntil'].includes(node.type)) walk(node.body, true, inCloneEvent, entityId);
      else if (['syncTell', 'tell'].includes(node.type)) walk(node.body, false, inCloneEvent, entityId);
      else {
        walk(node.body, inLoop, inCloneEvent, entityId);
        walk(node.then, inLoop, inCloneEvent, entityId);
        walk(node.else, inLoop, inCloneEvent, entityId);
      }
    }
  }
  for (const entity of program.entities || []) {
    for (const script of entity.scripts || []) walk(script.body, false, script.event==='mirrorStart', entity.id);
    for (const fn of entity.functions || []) walk(fn.body, false, false, entity.id);
  }
}
module.exports = { validateControl };
