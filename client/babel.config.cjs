// Used only by Jest. Vite handles JSX for development and builds.

// React Router ships ES modules that read import.meta.hot. CommonJS has no import.meta.
const stubImportMeta = ({ types: t }) => ({
  visitor: { MetaProperty(path) { if (path.node.meta.name === 'import') path.replaceWith(t.objectExpression([])); } },
});

module.exports = {
  presets: [
    ['@babel/preset-env', { targets: { node: 'current' }, modules: 'commonjs' }],
    ['@babel/preset-react', { runtime: 'automatic' }],
  ],
  plugins: [stubImportMeta],
};
