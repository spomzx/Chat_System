const sqlite3 = require('sqlite3').verbose();

console.log('🔄 测试SQLite3数据库连接...');
console.log('数据库路径:', '../../chat_system.db');

const db = new sqlite3.Database('../../chat_system.db', (err) => {
    if (err) {
        console.error('❌ 数据库连接失败:', err.message);
        console.error('错误代码:', err.code);
        return;
    }
    
    console.log('✅ 数据库连接成功');
    
    // 测试查询表结构
    db.all("SELECT name FROM sqlite_master WHERE type='table'", (err, tables) => {
        if (err) {
            console.error('❌ 查询表结构失败:', err.message);
        } else {
            console.log('📋 数据库表列表:');
            tables.forEach((table, index) => {
                console.log(`  ${index + 1}. ${table.name}`);
            });
            console.log(`共 ${tables.length} 个表`);
        }
        
        // 检查关键表
        const keyTables = ['users', 'conversations', 'messages', 'settings'];
        keyTables.forEach(tableName => {
            db.get(`SELECT COUNT(*) as count FROM ${tableName}`, (err, result) => {
                if (err) {
                    console.log(`  ${tableName}: ❌ 表不存在或无法访问`);
                } else {
                    console.log(`  ${tableName}: ✅ 存在 (${result.count} 条记录)`);
                }
            });
        });
        
        setTimeout(() => {
            db.close((err) => {
                if (err) {
                    console.error('关闭数据库连接错误:', err.message);
                } else {
                    console.log('🔒 数据库连接已关闭');
                }
            });
        }, 1000);
    });
});

// 检查SQLite3版本
const sqlite3Version = sqlite3.VERSION;
console.log('📦 SQLite3版本:', sqlite3Version);

// 检查编译配置
console.log('⚙️ 原生模块状态:', sqlite3.Database ? '已加载' : '未加载');