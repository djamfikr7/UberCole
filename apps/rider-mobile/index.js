// Local entry shim for hoisted monorepo: expo-router is hoisted to the root
// node_modules, so a bare "expo-router/entry" main breaks Metro's HMR entry
// resolution. Import it from here instead.
import 'expo-router/entry';
