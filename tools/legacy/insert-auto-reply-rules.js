const sqlite3 = require('sqlite3').verbose();

// 连接到SQLite数据库
const db = new sqlite3.Database('chat_system.db', (err) => {
  if (err) {
    console.error('Error opening database:', err.message);
    return;
  }
  console.log('Connected to the SQLite database.');
});

// 自动回复规则配置
const AUTO_REPLY_RULES = [
  {
    keyword: 'hello',
    matchPattern: '(?i)(hello|hi|hey|你好|嗨)',
    replyText: '您好！欢迎联系我们。有什么可以帮助您的吗？',
    groupName: '问候语',
    sites: '["all"]',
    enabled: 1,
    priority: 10
  },
  {
    keyword: 'price',
    matchPattern: '(?i)(价格|多少钱|price|cost|fee)',
    replyText: '我们的产品价格根据型号和配置有所不同。请告诉我们您感兴趣的具体产品，我们将为您提供详细报价。',
    groupName: '价格咨询',
    sites: '["all"]',
    enabled: 1,
    priority: 5
  },
  {
    keyword: 'support',
    matchPattern: '(?i)(帮助|support|help|客服|人工)',
    replyText: '我们的客服工作时间是周一至周五 9:00-18:00。您也可以留下联系方式，我们会尽快回复您。',
    groupName: '客服支持',
    sites: '["all"]',
    enabled: 1,
    priority: 8
  },
  {
    keyword: 'order-status',
    matchPattern: '(?i)(订单|状态|order|status|tracking|物流)',
    replyText: '请提供您的订单号，我们可以帮您查询订单状态和物流信息。',
    groupName: '订单查询',
    sites: '["all"]',
    enabled: 1,
    priority: 7
  },
  {
    keyword: 'return-policy',
    matchPattern: '(?i)(退货|退款|return|refund|exchange|换货)',
    replyText: '我们提供7天无理由退货服务。商品需保持完好，不影响二次销售。具体退货流程请参考我们的退货政策页面。',
    groupName: '退货政策',
    sites: '["all"]',
    enabled: 1,
    priority: 6
  },
  {
    keyword: 'business-hours',
    matchPattern: '(?i)(营业时间|工作时间|business hours|open|close)',
    replyText: '我们的营业时间是：周一至周五 9:00-18:00，周六 10:00-16:00，周日休息。',
    groupName: '营业时间',
    sites: '["all"]',
    enabled: 1,
    priority: 9
  },
  {
    keyword: 'contact',
    matchPattern: '(?i)(联系|电话|phone|email|邮箱|地址)',
    replyText: '客服电话：400-123-4567\n电子邮箱：support@example.com\n公司地址：XX市XX区XX路XX号',
    groupName: '联系方式',
    sites: '["all"]',
    enabled: 1,
    priority: 4
  },
  {
    keyword: 'thanks',
    matchPattern: '(?i)(谢谢|感谢|thanks|thank you|appreciate)',
    replyText: '不客气！很高兴能为您服务。如果还有其他问题，请随时联系我们。',
    groupName: '感谢回复',
    sites: '["all"]',
    enabled: 1,
    priority: 3
  }
];

// 首先检查auto_reply表是否存在
db.get("SELECT name FROM sqlite_master WHERE type='table' AND name='auto_reply';", (err, row) => {
  if (err) {
    console.error('Error checking table:', err.message);
    db.close();
    return;
  }

  if (!row) {
    console.log('Auto_reply table does not exist. Creating...');
    // 创建auto_reply表
    db.run(`
      CREATE TABLE auto_reply (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        keyword TEXT UNIQUE,
        matchPattern TEXT,
        replyText TEXT,
        groupName TEXT DEFAULT '默认分组',
        sites TEXT,
        enabled BOOLEAN DEFAULT 1,
        priority INTEGER DEFAULT 0,
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `, (err) => {
      if (err) {
        console.error('Error creating table:', err.message);
        db.close();
        return;
      }
      console.log('Auto_reply table created successfully.');
      insertRules();
    });
  } else {
    console.log('Auto_reply table exists.');
    insertRules();
  }
});

function insertRules() {
  console.log('\n=== 开始插入自动回复规则 ===');
  let successCount = 0;
  let failCount = 0;
  
  // 先删除可能存在的旧规则（可选）
  db.run('DELETE FROM auto_reply', (err) => {
    if (err) {
      console.error('Error deleting old rules:', err.message);
    } else {
      console.log('Cleared existing auto-reply rules.');
    }
    
    // 插入新规则
    AUTO_REPLY_RULES.forEach((rule, index) => {
      const sql = `
        INSERT INTO auto_reply (keyword, matchPattern, replyText, groupName, sites, enabled, priority)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `;
      
      db.run(sql, [
        rule.keyword,
        rule.matchPattern,
        rule.replyText,
        rule.groupName,
        rule.sites,
        rule.enabled,
        rule.priority
      ], function(err) {
        if (err) {
          console.error(`Failed to insert rule "${rule.keyword}":`, err.message);
          failCount++;
        } else {
          console.log(`Inserted rule "${rule.keyword}" with ID: ${this.lastID}`);
          successCount++;
        }
        
        // 如果是最后一个规则，显示结果并关闭数据库
        if (index === AUTO_REPLY_RULES.length - 1) {
          console.log('\n=== 插入结果汇总 ===');
          console.log(`成功: ${successCount} 条`);
          console.log(`失败: ${failCount} 条`);
          
          // 验证插入的规则
          db.all('SELECT id, keyword, matchPattern, enabled FROM auto_reply ORDER BY id', (err, rows) => {
            if (err) {
              console.error('Error verifying rules:', err.message);
            } else {
              console.log('\n当前自动回复规则:');
              rows.forEach(row => {
                console.log(`  ID: ${row.id}, Keyword: "${row.keyword}", Enabled: ${row.enabled}`);
              });
            }
            db.close();
          });
        }
      });
    });
  });
}