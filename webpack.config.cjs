// webpack.config.cjs
module.exports = {
  mode: 'production',
  output: {
    filename: 'scripts.js',
  },
  module: {
    rules: [
      {
        test: /\.(js|jsx)$/,
        exclude: /(node_modules)/,
        use: ['babel-loader']
      },
    ],
  },
};
