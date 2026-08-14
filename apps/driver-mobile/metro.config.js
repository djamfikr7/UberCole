/* eslint-disable */

/**
 * Metro config for UberCole driver-mobile (npm-workspaces monorepo).
 *
 * - watchFolders / nodeModulesPaths let Metro see the monorepo root so the
 *   @ubercole/* workspace packages and hoisted deps resolve correctly.
 * - On the `web` platform, `react-native-maps` is redirected to a local stub
 *   (src/lib/react-native-maps-web-stub.tsx). Its native components deep-import
 *   `react-native/Libraries/...`, which has no web `Platform.js` and breaks the
 *   web bundle. Native platforms keep the real library.
 * - react / react-dom are pinned to the app's React 18 copies (the monorepo
 *   root hoists react@19 for the Next.js web apps).
 */

const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');
const path = require('path');

const projectRoot = __dirname;
const monorepoRoot = path.resolve(projectRoot, '../..');

const config = getDefaultConfig(projectRoot);

config.watchFolders = [monorepoRoot];

config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(monorepoRoot, 'node_modules'),
];

const mapsWebStub = path.resolve(monorepoRoot, 'packages/ui/src/react-native-maps-web-stub.tsx');

// The monorepo root hoists react@19 (used by the Next.js web apps), but this
// mobile app must use its own react@18. Without pinning, Metro resolves `react`
// to the root copy for hoisted packages (e.g. react-native-web) while app source
// uses the local copy -> "React Element from an older version" at runtime.
const resolveFromApp = (moduleName) => require.resolve(moduleName, { paths: [projectRoot] });

const { resolveRequest } = config.resolver;

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (platform === 'web' && moduleName === 'react-native-maps') {
    return { type: 'sourceFile', filePath: mapsWebStub };
  }
  // Pin react / react-dom (and their subpaths) to the app's React 18 copies.
  if (
    moduleName === 'react' ||
    moduleName.startsWith('react/') ||
    moduleName === 'react-dom' ||
    moduleName.startsWith('react-dom/')
  ) {
    return { type: 'sourceFile', filePath: resolveFromApp(moduleName) };
  }
  if (typeof resolveRequest === 'function') {
    return resolveRequest(context, moduleName, platform);
  }
  return context.resolveRequest(context, moduleName, platform);
};

// withNativeWind wires up the NativeWind Metro plugin, which compiles the
// Tailwind directives in src/global.css into real CSS for web and maps
// `className` props to styles. Without it the raw `@tailwind` directives are
// injected uncompiled and every className is ignored ("text mode" rendering).
module.exports = withNativeWind(config, { input: './src/global.css' });
