const sqlite3 = require('sqlite3').verbose();

// 连接到SQLite数据库
const db = new sqlite3.Database('chat_system.db', (err) => {
  if (err) {
    console.error('Error opening database:', err.message);
    return;
  }
  console.log('Connected to the SQLite database.');
});

// 查询管理员用户
db.all('SELECT id, username, password, isAdmin, role FROM user WHERE username = "admin"', (err, rows) => {
  if (err) {
    console.error('Error querying admin user:', err.message);
    db.close();
    return;
  }
  
  console.log('Admin user(s) found:', rows.length);
  rows.forEach(row => {
    console.log(`ID: ${row.id}`);
    console.log(`Username: ${row.username}`);
    console.log(`Password hash: ${row.password}`);
    console.log(`isAdmin: ${row.isAdmin}`);
    console.log(`Role: ${row.role}`);
    console.log('---');
  });
  
  db.close();
});