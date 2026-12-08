// The app runs the web client's in-browser engine (web/src/engine) on the device instead of keeping a copy, so
// there is one TypeScript port of the API and the contract scenario keeps it honest. This repo is not an npm
// workspace, so Metro has to be told about the two sibling folders it reads from and about the `@shared/` alias
// that web/src/api/catalog.ts uses for shared/catalog.json.
const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const repoRoot = path.resolve(__dirname, "..");
const config = getDefaultConfig(__dirname);

config.watchFolders = [path.join(repoRoot, "web", "src"), path.join(repoRoot, "shared")];

// Packages imported by those files (including Babel's runtime helpers that the transform adds) must come from
// mobile/node_modules. Left alone, Metro would look in web/node_modules first and could bundle a second React.
const fromApp = path.join(__dirname, "index.js");
const outside = (file) => !path.resolve(file).startsWith(__dirname + path.sep);
const bare = (name) => !name.startsWith(".") && !path.isAbsolute(name);

const resolveDefault = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName.startsWith("@shared/")) {
    return { type: "sourceFile", filePath: path.join(repoRoot, "shared", moduleName.slice("@shared/".length)) };
  }
  const resolve = resolveDefault ?? context.resolveRequest;
  if (bare(moduleName) && outside(context.originModulePath)) {
    return resolve({ ...context, originModulePath: fromApp }, moduleName, platform);
  }
  return resolve(context, moduleName, platform);
};

module.exports = config;
