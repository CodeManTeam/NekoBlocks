const FACE_PREDICATES = {
  faceEmotionIs: { block: 'get_emotion', field: 'emotion', values: ['happy', 'fear', 'angry', 'disgust', 'sad', 'surprise', 'neutral', 'pouty', 'grimace'] },
  faceShapeIs: { block: 'get_face_shape', field: 'face_shape', values: ['square', 'triangle', 'oval', 'heart', 'round'] },
  faceGenderIs: { block: 'get_gender', field: 'gender', values: ['male', 'female'] },
  faceGlassesIs: { block: 'get_glasses', field: 'glasses', values: ['sun', 'common', 'none'] }
};
module.exports = { FACE_PREDICATES };
