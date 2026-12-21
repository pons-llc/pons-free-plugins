module.exports = {
  rootDir: '.',
  testEnvironment: 'node',
  testMatch: ['<rootDir>/e2e/**/*.e2e.test.js'],
  testTimeout: 60000,
  // 検証環境アプリの設定変更(デプロイ)を伴うため直列で実行する。
  maxWorkers: 1,
};
