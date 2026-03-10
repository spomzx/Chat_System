const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.join(__dirname, 'chat_system.db');
const db = new sqlite3.Database(dbPath, sqlite3.OPEN_READONLY, (err) => {
  if (err) {
    console.error('无法打开数据库:', err.message);
    process.exit(1);
  }
  console.log('已连接到数据库');
});

// 查询 auto_reply 表
db.all('SELECT * FROM auto_reply ORDER BY priority DESC, createdAt ASC', (err, rows) => {
  if (err) {
    console.error('查询错误:', err.message);
    db.close();
    return;
  }
  
  console.log(`找到 ${rows.length} 条自动回复规则:`);
  rows.forEach((row, index) => {
    console.log(`\n[${index + 1}] ID: ${row.id}`);
    console.log(`   关键词: ${row.keyword}`);
    console.log(`   匹配模式: ${row.matchPattern}`);
    console.log(`   回复文本: ${row.replyText}`);
    console.log(`   分组: ${row.groupName}`);
    console.log(`   站点: ${row.sites ? JSON.parse(row.sites).join(', ') : '无'}`);
    console.log(`   启用: ${row.enabled ? '是' : '否'}`);
    console.log(`   优先级: ${row.priority}`);
    console.log(`   创建时间: ${row.createdAt}`);
  });

  // 测试匹配功能
  if (rows.length > 0) {
    console.log('\n--- 测试匹配功能 ---');
    const enabledRules = rows.filter(r => r.enabled);
    console.log(`已启用的规则: ${enabledRules.length} 条`);
    
    const testTexts = ['你好', 'hello', '价格', '客服', '谢谢'];
    testTexts.forEach(text => {
      let matched = false;
      for (const rule of enabledRules) {
        try {
          const regex = new RegExp(rule.matchPattern, 'i');
          if (regex.test(text)) {
            console.log(`文本 "${text}" 匹配规则 ID ${rule.id}: "${rule.keyword}" -> "${rule.replyText}"`);
            matched = true;
            break;
          }
        } catch (e) {
          // 忽略无效正则
        }
      }
      if (!matched) {
        console.log(`文本 "${text}" 未匹配任何规则`);
      }
    });
  }

  db.close();
});