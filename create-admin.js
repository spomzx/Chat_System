const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcrypt');

// 连接到SQLite数据库
const db = new sqlite3.Database('chat_system.db', (err) => {
  if (err) {
    console.error('Error opening database:', err.message);
  } else {
    console.log('Connected to the SQLite database.');
  }
});

// 检查users表是否存在
const checkTableAndCreateAdmin = () => {
  // 先检查表是否存在
  db.get("SELECT name FROM sqlite_master WHERE type='table' AND name='user';", (err, row) => {
    if (err) {
      console.error('Error checking table:', err.message);
      db.close();
      return;
    }

    if (!row) {
      console.log('User table does not exist. Creating...');
      // 创建用户表
      db.run(`
        CREATE TABLE user (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          username TEXT UNIQUE,
          password TEXT,
          isAdmin BOOLEAN DEFAULT 0,
          createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
          updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP
        )
      `, (err) => {
        if (err) {
          console.error('Error creating table:', err.message);
          db.close();
          return;
        }
        console.log('User table created successfully.');
        createAdminUser();
      });
    } else {
      console.log('User table exists.');
      createAdminUser();
    }
  });
};

// 创建管理员用户
const createAdminUser = () => {
  // 检查是否已存在admin用户
  db.get('SELECT * FROM user WHERE username = ?', ['admin'], (err, row) => {
    if (err) {
      console.error('Error checking admin user:', err.message);
      db.close();
      return;
    }

    if (row) {
      console.log('Admin user already exists.');
      db.close();
      return;
    }

    const adminPassword = process.env.ADMIN_PASSWORD;
    if (!adminPassword) {
      console.error('ADMIN_PASSWORD not set. Please set ADMIN_PASSWORD environment variable.');
      db.close();
      return;
    }

    // 哈希密码
    bcrypt.hash(adminPassword, 10, (err, hashedPassword) => {
      if (err) {
        console.error('Error hashing password:', err.message);
        db.close();
        return;
      }

      // 插入管理员用户
      db.run(
        'INSERT INTO user (username, password, isAdmin) VALUES (?, ?, ?)',
        ['admin', hashedPassword, 1],
        (err) => {
          if (err) {
            console.error('Error creating admin user:', err.message);
          } else {
            console.log('Admin user created successfully.');
          }
          db.close();
        }
      );
    });
  });
};

// 执行流程
checkTableAndCreateAdmin();