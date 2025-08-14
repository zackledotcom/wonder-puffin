module.exports = {
  root: true,
  env: {
    browser: true,
    es2022: true,
    node: true,
  },
  extends: [
    'eslint:recommended',
    '@electron-toolkit/eslint-config-ts/recommended',
  ],
  parser: '@typescript-eslint/parser',
  parserOptions: {
    ecmaVersion: 'latest',
    sourceType: 'module',
    ecmaFeatures: {
      jsx: true,
    },
  },
  plugins: ['@typescript-eslint'],
  rules: {
    // SECURITY: Prevent direct electron usage in renderer
    'no-restricted-globals': [
      'error',
      {
        name: 'require',
        message: 'Use import statements instead of require() for better security and ES modules compliance.'
      }
    ],
    
    // Basic JavaScript rules
    'no-console': 'off',
    'no-debugger': 'error',
    'no-unused-vars': 'off', // Use TypeScript version instead
    '@typescript-eslint/no-unused-vars': 'warn',
    'prefer-const': 'error',
    'no-var': 'error',
    // TypeScript specific - only functional rules
    '@typescript-eslint/no-explicit-any': 'off',
    '@typescript-eslint/ban-types': 'off',
    '@typescript-eslint/explicit-function-return-type': 'off', // Style-only
    '@typescript-eslint/no-require-imports': 'warn', // Functional risk in ESM
    '@typescript-eslint/no-empty-object-type': 'off', // Style-only
    // Functional issues only
    'no-empty': 'error',
    'no-case-declarations': 'error',
    'no-unreachable': 'error',
  },
  settings: {
    react: {
      version: 'detect',
    },
  },
  overrides: [
    {
      files: ['*.test.ts', '*.test.tsx', '*.spec.ts', '*.spec.tsx'],
      env: {
        jest: true,
      },
    },
    {
      files: ['src/main/**/*', 'src/preload/**/*'],
      env: {
        node: true,
        browser: false,
      },
      globals: {
        NodeJS: 'readonly',
      },
    },
    {
      files: ['src/renderer/**/*'],
      env: {
        browser: true,
        node: false,
      },
      globals: {
        Electron: 'readonly',
      },
      rules: {
        // SECURITY: Prevent direct ipcRenderer usage in renderer
        'no-restricted-imports': [
          'error',
          {
            name: 'electron',
            message: 'Use window.api from preload instead for security. Direct ipcRenderer usage is forbidden.'
          }
        ]
      }
    },
  ],
}
