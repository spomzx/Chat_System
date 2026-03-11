const fs = require('fs');
const { execSync } = require('child_process');

console.log('=== 最小化依赖安装方案 ===');

try {
  // 读取 package.json
  const pkg = JSON.parse(fs.readFileSync('./package.json', 'utf8'));
  
  console.log('\n=== 核心依赖 ===');
  const coreDeps = {
    '@nestjs/common': pkg.dependencies['@nestjs/common'],
    '@nestjs/core': pkg.dependencies['@nestjs/core'],
    'express': pkg.dependencies['express'],
    'sqlite3': pkg.dependencies['sqlite3'],
    'socket.io': pkg.dependencies['socket.io'],
    'typeorm': pkg.dependencies['typeorm'],
    'reflect-metadata': pkg.dependencies['reflect-metadata'],
    'rxjs': pkg.dependencies['rxjs'],
    'class-validator': pkg.dependencies['class-validator'],
    'class-transformer': pkg.dependencies['class-transformer']
  };
  
  Object.entries(coreDeps).forEach(([dep, version]) => {
    if (version) {
      console.log(`  ${dep}: ${version}`);
    }
  });
  
  console.log('\n=== 开发依赖 ===');
  const devDeps = {
    '@nestjs/cli': pkg.devDependencies?.['@nestjs/cli'],
    '@nestjs/schematics': pkg.devDependencies?.['@nestjs/schematics'],
    '@nestjs/testing': pkg.devDependencies?.['@nestjs/testing'],
    'typescript': pkg.devDependencies?.['typescript'],
    'jest': pkg.devDependencies?.['jest'],
    '@types/node': pkg.devDependencies?.['@types/node'],
    '@types/jest': pkg.devDependencies?.['@types/jest']
  };
  
  Object.entries(devDeps).forEach(([dep, version]) => {
    if (version) {
      console.log(`  ${dep}: ${version}`);
    }
  });
  
  console.log('\n=== 安装建议 ===');
  console.log('1. 先安装核心运行时依赖:');
  const installCmd = Object.entries(coreDeps)
    .filter(([dep, version]) => version)
    .map(([dep, version]) => `${dep}@${version}`)
    .join(' ');
  console.log(`   npm install ${installCmd}`);
  
  console.log('\n2. 然后安装开发依赖:');
  const devInstallCmd = Object.entries(devDeps)
    .filter(([dep, version]) => version)
    .map(([dep, version]) => `${dep}@${version}`)
    .join(' ');
  console.log(`   npm install --save-dev ${devInstallCmd}`);
  
  console.log('\n3. 解决特定问题:');
  console.log('   - SQLite3 需要原生编译: npm rebuild sqlite3');
  console.log('   - 如果仍有权限问题: sudo chown -R $USER:$USER node_modules');
  
} catch (err) {
  console.error('错误:', err.message);
}