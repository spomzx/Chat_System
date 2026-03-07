// 测试配置模块是否正常工作
const { configuration } = require('./dist/config/configuration');

console.log('🔧 测试配置模块...');
console.log('=' .repeat(50));

// 模拟环境变量
process.env.NODE_ENV = 'development';
process.env.PORT = '4000';
process.env.DATABASE_PATH = 'test.db';
process.env.TYPEORM_SYNCHRONIZE = 'true';
process.env.CORS_ORIGINS = 'http://localhost:3000,http://localhost:4000';

const config = configuration();

console.log('配置详情:');
console.log('- NODE_ENV:', config.NODE_ENV);
console.log('- PORT:', config.PORT);
console.log('- DATABASE_PATH:', config.DATABASE_PATH);
console.log('- TYPEORM_SYNCHRONIZE:', config.TYPEORM_SYNCHRONIZE);
console.log('- CORS_ORIGINS:', config.CORS_ORIGINS);
console.log('- API_PREFIX:', config.API_PREFIX);
console.log('- REQUEST_BODY_LIMIT:', config.REQUEST_BODY_LIMIT);

console.log('\n✅ 配置测试完成！');
console.log('=' .repeat(50));

// 验证配置
const errors = [];

if (typeof config.PORT !== 'number') {
  errors.push('PORT 应该是数字');
}

if (config.PORT < 1 || config.PORT > 65535) {
  errors.push('PORT 应该在 1-65535 范围内');
}

if (typeof config.TYPEORM_SYNCHRONIZE !== 'boolean') {
  errors.push('TYPEORM_SYNCHRONIZE 应该是布尔值');
}

if (errors.length > 0) {
  console.log('\n❌ 配置验证失败:');
  errors.forEach(error => console.log(`  - ${error}`));
  process.exit(1);
} else {
  console.log('\n🎉 所有配置验证通过！');
}
