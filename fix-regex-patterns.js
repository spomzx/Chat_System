const sqlite3 = require('sqlite3').verbose();

// 连接到SQLite数据库
const db = new sqlite3.Database('chat_system.db', (err) => {
  if (err) {
    console.error('Error opening database:', err.message);
    return;
  }
  console.log('Connected to the SQLite database.');
});

// 修复正则表达式模式：移除 (?i) 前缀，因为我们在代码中已经使用了 'i' 标志
const fixPattern = (pattern) => {
  // 移除开头的 (?i) 或 (?i: 等变体
  if (pattern.startsWith('(?i)')) {
    return pattern.substring(4);
  }
  if (pattern.startsWith('(?i:')) {
    // 移除 (?i: 和对应的闭合括号
    return pattern.substring(4, pattern.length - 1);
  }
  return pattern;
};

// 获取所有规则
db.all('SELECT id, keyword, matchPattern FROM auto_reply', (err, rows) => {
  if (err) {
    console.error('Error querying rules:', err.message);
    db.close();
    return;
  }
  
  console.log(`Found ${rows.length} rules to check.`);
  let updatedCount = 0;
  
  rows.forEach(row => {
    const originalPattern = row.matchPattern;
    const fixedPattern = fixPattern(originalPattern);
    
    if (originalPattern !== fixedPattern) {
      console.log(`Rule ID ${row.id} (${row.keyword}):`);
      console.log(`  Original: ${originalPattern}`);
      console.log(`  Fixed:    ${fixedPattern}`);
      
      // 更新数据库
      db.run('UPDATE auto_reply SET matchPattern = ? WHERE id = ?', [fixedPattern, row.id], (err) => {
        if (err) {
          console.error(`  Error updating rule ${row.id}:`, err.message);
        } else {
          console.log(`  Updated successfully.`);
          updatedCount++;
        }
      });
    }
  });
  
  // 等待所有更新完成
  setTimeout(() => {
    console.log(`\nUpdated ${updatedCount} rules.`);
    
    // 验证修复后的规则
    db.all('SELECT id, keyword, matchPattern FROM auto_reply', (err, rows) => {
      if (err) {
        console.error('Error verifying rules:', err.message);
      } else {
        console.log('\nCurrent patterns:');
        rows.forEach(row => {
          console.log(`  ID ${row.id} (${row.keyword}): ${row.matchPattern}`);
        });
      }
      db.close();
    });
  }, 1000);
});