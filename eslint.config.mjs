import firebaseRules from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'node_modules/**/*', 'src/**/*'],
  },
  {
    files: ['**/*.rules'],
    plugins: {
      'firebase-rules': firebaseRules,
    },
    languageOptions: {
      parser: firebaseRules.parser,
    },
    rules: {
      ...firebaseRules.configs.recommended.rules,
    },
  },
];
