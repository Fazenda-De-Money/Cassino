import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      'dist/**',
      'node_modules/**',
      'coverage/**',
      'load/**',
      'reports/**',
      'sbom/**',
      'apps/**',
      'sim/**',
      'cmd/**',
      'internal/**',
      'bin/**',
      '.pgdata/**',
      '.redisdata/**',
      'data/**',
      'backups/**'
    ]
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: {
      globals: {
        ...globals.node
      }
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }
      ],
      'no-restricted-imports': [
        'error',
        {
          paths: [
            { name: 'stripe', message: 'Provedores financeiros reais são proibidos no CORE_ZERO.' },
            { name: 'mercadopago', message: 'Provedores financeiros reais são proibidos no CORE_ZERO.' },
            { name: 'braintree', message: 'Provedores financeiros reais são proibidos no CORE_ZERO.' },
            { name: 'pagarme', message: 'Provedores financeiros reais são proibidos no CORE_ZERO.' }
          ],
          patterns: ['@adyen/*', 'paypal-*']
        }
      ]
    }
  }
);
