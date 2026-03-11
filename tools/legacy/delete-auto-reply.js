const sqlite3 = require('sqlite3').verbose();
const path = require('path');

// 数据库路径
const dbPath = path.join(__dirname, 'chat_system.db');

// 连接到数据库
const db = new sqlite3.Database(dbPath, sqlite3.OPEN_READWRITE, (err) => {
  if (err) {
    console.error('无法连接到数据库:', err.message);
    return;
  }
  console.log('已连接到 SQLite 数据库');
});

// 首先查看现有的自动回复规则
db.all('SELECT * FROM auto_reply', (err, rows) => {
  if (err) {
    console.error('查询错误:', err.message);
    db.close();
    return;
  }
  
  console.log('当前自动回复规则:');
  console.log('===================');
  rows.forEach((row, index) => {
    console.log(`规则 ${index + 1}:`);
    console.log(`  ID: ${row.id}`);
    console.log(`  关键词: ${row.keyword}`);
    console.log(`  匹配模式: ${row.matchPattern}`);
    console.log(`  回复内容: ${row.replyText}`);
    console.log(`  分组: ${row.groupName}`);
    console.log(`  启用: ${row.enabled ? '是' : '否'}`);
    console.log(`  优先级: ${row.priority}`);
    console.log(`  创建时间: ${row.createdAt}`);
    console.log('---');
  });
  
  // 询问用户要删除哪个规则
  if (rows.length === 0) {
    console.log('没有找到自动回复规则');
    db.close();
    return;
  }
  
  // 删除所有规则（或者根据用户指定的规则）
  const deleteAll = process.argv.includes('--all');
  const deleteId = process.argv.find(arg => arg.startsWith('--id='));
  
  if (deleteAll) {
    console.log('\n删除所有自动回复规则...');
    db.run('DELETE FROM auto_reply', function(err) {
      if (err) {
        console.error('删除错误:', err.message);
      } else {
        console.log(`已删除 ${this.changes} 条规则`);
      }
      db.close();
    });
  } else if (deleteId) {
    const id = deleteId.split('=')[1];
    console.log(`\n删除 ID 为 ${id} 的规则...`);
    db.run('DELETE FROM auto_reply WHERE id = ?', [id], function(err) {
      if (err) {
        console.error('删除错误:', err.message);
      } else {
        if (this.changes > 0) {
          console.log(`已删除 ID ${id} 的规则`);
        } else {
          console.log(`未找到 ID ${id} 的规则`);
        }
      }
      db.close();
    });
  } else {
    // 默认删除所有规则
    console.log('\n删除所有自动回复规则...');
    db.run('DELETE FROM auto_reply', function(err) {
      if (err) {
        console.error('删除错误:', err.message);
      } else {
        console.log(`已删除 ${this.changes} 条规则`);
      }
      db.close();
    });
  }
});