// music-metadata is an ES module, so it is loaded with a dynamic import
const musicMetaPromise = import('music-metadata');

function fileDuration(path) {
  return musicMetaPromise
      .then((musicMeta) => musicMeta.parseFile(path, { duration: true }))
      .then((info) => {
        return Math.ceil(info.format.duration * 1000);
      })
}

module.exports = fileDuration;
