import js from '@eslint/js'
import vue from 'eslint-plugin-vue'
import globals from 'globals'

export default [
  { ignores: ['**/dist/', '**/data/'] },
  js.configs.recommended,
  ...vue.configs['flat/essential'],
  { rules: { 'no-unused-vars': ['error', { argsIgnorePattern: '^_' }] } },
  { files: ['backend/**', '*.js', 'frontend/*.js'], languageOptions: { globals: globals.node } },
  { files: ['frontend/{src,test}/**'], languageOptions: { globals: globals.browser } }
]
