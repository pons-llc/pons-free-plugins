module.exports = {
  rootDir: '.',
  testEnvironment: 'node',
  testMatch: ['<rootDir>/e2e/**/*.e2e.test.js'],
  testTimeout: 60000,
  // 検証環境アプリへのデプロイを伴うため直列実行にする
  maxWorkers: 1,
};
