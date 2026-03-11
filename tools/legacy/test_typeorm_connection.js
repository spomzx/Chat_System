// TypeORM数据库连接测试
const { DataSource } = require('typeorm');
const path = require('path');

console.log('🔄 测试TypeORM数据库连接...');
console.log('当前目录:', __dirname);

// 数据库配置
const config = {
  type: 'sqlite',
  database: path.join(__dirname, '../../chat_system.db'),
  synchronize: false, // 测试时关闭同步，避免数据丢失
  logging: true,
  entities: [], // 暂时不加载实体
};

console.log('数据库配置:', {
  type: config.type,
  database: config.database,
  databaseExists: require('fs').existsSync(config.database),
  fileSize: require('fs').existsSync(config.database) ? 
    Math.round(require('fs').statSync(config.database).size / 1024 / 1024) + 'MB' : '文件不存在',
});

// 创建数据源
const dataSource = new DataSource(config);

// 测试连接
async function testConnection() {
  try {
    console.log('\n🔌 尝试连接数据库...');
    
    // 检查数据库文件是否存在
    const fs = require('fs');
    if (!fs.existsSync(config.database)) {
      console.error('❌ 数据库文件不存在:', config.database);
      console.log('当前目录文件:', __dirname);
      console.log('相对路径尝试...');
      
      // 尝试几种可能的路径
      const possiblePaths = [
        path.join(__dirname, 'chat_system.db'),
        path.join(__dirname, '../chat_system.db'),
        path.join(__dirname, '../../../chat_system.db'),
        path.join(process.cwd(), 'chat_system.db'),
        '/mnt/e/客服/chat_system.db',
      ];
      
      possiblePaths.forEach(p => {
        if (fs.existsSync(p)) {
          console.log(`✅ 找到数据库文件: ${p}`);
          console.log(`   大小: ${Math.round(fs.statSync(p).size / 1024 / 1024)}MB`);
        }
      });
      
      return;
    }
    
    // 尝试连接
    await dataSource.initialize();
    console.log('✅ TypeORM数据库连接成功');
    
    // 测试简单查询
    const result = await dataSource.query('SELECT name FROM sqlite_master WHERE type="table" LIMIT 10');
    console.log('📋 数据库表列表:');
    result.forEach((row, index) => {
      console.log(`  ${index + 1}. ${row.name}`);
    });
    
    // 测试关键表
    const keyTables = ['users', 'conversations', 'messages'];
    for (const table of keyTables) {
      try {
        const countResult = await dataSource.query(`SELECT COUNT(*) as count FROM ${table}`);
        console.log(`  ${table}: ✅ 存在 (${countResult[0].count} 条记录)`);
      } catch (err) {
        console.log(`  ${table}: ❌ 不存在或无法访问 (${err.message})`);
      }
    }
    
    // 关闭连接
    await dataSource.destroy();
    console.log('🔒 数据库连接已关闭');
    
  } catch (error) {
    console.error('❌ TypeORM连接失败:', error.message);
    console.error('错误详情:', error);
    
    // 尝试直接SQLite连接
    console.log('\n🔄 尝试直接SQLite3连接...');
    try {
      const sqlite3 = require('sqlite3').verbose();
      const db = new sqlite3.Database(config.database);
      
      db.all('SELECT name FROM sqlite_master WHERE type="table"', (err, tables) => {
        if (err) {
          console.error('❌ SQLite3直接连接也失败:', err.message);
        } else {
          console.log('✅ SQLite3直接连接成功');
          console.log('表数量:', tables.length);
        }
        db.close();
      });
    } catch (sqliteError) {
      console.error('❌ SQLite3模块可能未正确安装:', sqliteError.message);
    }
  }
}

// 执行测试
testConnection().catch(err => {
  console.error('测试执行失败:', err);
});