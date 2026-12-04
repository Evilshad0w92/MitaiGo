// Permite empaquetar el diccionario (assets/dict/jmdict.db) como asset.
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.resolver.assetExts.push('db');

module.exports = config;
