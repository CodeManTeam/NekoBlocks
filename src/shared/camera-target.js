function validCameraTarget(project, kind, entityId, target) {
  if (target === 'stage') return true;
  if (target === '__self') return kind === 'actors';
  if (typeof target !== 'string') return false;
  const sceneId = kind === 'scenes' ? entityId : project.theatre?.actors?.[entityId]?.scene;
  return !!sceneId && !!project.theatre?.actors?.[target] && project.theatre.actors[target].scene === sceneId;
}
module.exports = { validCameraTarget };
