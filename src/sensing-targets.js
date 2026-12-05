// Target values are defined by the Kitten4 sensing toolbox.
function validCollisionTarget(project, entity, target, first = false) {
  if (typeof target !== 'string') return false;
  const special = first ? ['__self'] : ['__mouse','__edge','__edge_left','__edge_right','__edge_top','__edge_bottom'];
  if (special.includes(target) || ['camp_red','camp_yellow','camp_blue'].includes(target)) return true;
  const scene = entity.kind === 'scenes' ? entity.id : project.theatre?.actors?.[entity.id]?.scene;
  return !!scene && !!project.theatre?.actors?.[target] && project.theatre.actors[target].scene === scene || !!project.theatre?.groups?.[target] && (project.theatre.scenes?.[scene]?.group_order || []).includes(target);
}
function validActorTarget(project, entity, target) {
  if (target === '__self') return true;
  const scene = entity.kind === 'scenes' ? entity.id : project.theatre?.actors?.[entity.id]?.scene;
  return !!scene && !!project.theatre?.actors?.[target] && project.theatre.actors[target].scene === scene;
}
function validActorAttribute(project, entity, target, attribute) {
  if (!validActorTarget(project, entity, target) || typeof attribute !== 'string') return false;
  if (Array.from({length:18},(_,i)=>String(i)).includes(attribute)) return true;
  if (!/^[a-zA-Z0-9]{8}-[a-zA-Z0-9]{4}-[a-zA-Z0-9]{4}-[a-zA-Z0-9]{4}-[a-zA-Z0-9]{12}$/.test(attribute)) return false;
  const variable = project.variables?.[attribute], targetId = target === '__self' ? entity.id : target;
  return !!variable && !variable.is_global && variable.current_entity === targetId && variable.type !== 'list';
}
module.exports = { validCollisionTarget, validActorTarget, validActorAttribute };
