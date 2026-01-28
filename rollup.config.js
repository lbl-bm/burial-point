import babel from 'rollup-plugin-babel';
import { terser } from 'rollup-plugin-terser';
import resolve from '@rollup/plugin-node-resolve';
import commonjs from '@rollup/plugin-commonjs';

export default {
  input: 'src/index.js',
  output: [
    {
      file: 'dist/burial-point.js',
      format: 'umd',
      name: 'BurialPoint'
    },
    {
      file: 'dist/burial-point.min.js',
      format: 'umd',
      name: 'BurialPoint',
      plugins: [terser()]
    },
    {
      file: 'dist/burial-point.esm.js',
      format: 'es'
    }
  ],
  plugins: [
    resolve(),
    commonjs(),
    babel({
      exclude: 'node_modules/**'
    })
  ],
  external: ['react', 'react-dom']
};