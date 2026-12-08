// A project-wide config (rather than relying on the implicit default) so the same preset also applies to the
// engine files Metro and Jest load from ../web/src.
module.exports = function (api) {
  api.cache(true);
  return { presets: ["babel-preset-expo"] };
};
