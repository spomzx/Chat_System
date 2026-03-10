const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('chat_system.db');

console.log('正在查询用户表...\n');

// 先查看用户表有哪些列
db.all("PRAGMA table_info(user)", (err, columns) => {
  if (err) {
    console.error('获取表结构时出错:', err.message);
    db.close();
    return;
  }
  
  console.log('=== 用户表结构 ===');
  columns.forEach(col => {
    console.log(`  ${col.name} (${col.type})`);
  });
  console.log('');
  
  // 构建查询语句，只查询存在的列
  const columnNames = columns.map(col => col.name);
  const selectColumns = columnNames.join(', ');
  
  // 查询所有用户
  db.all(`SELECT ${selectColumns} FROM user ORDER BY id`, (err, rows) => {
    if (err) {
      console.error('查询用户表时出错:', err.message);
      db.close();
      return;
    }
    
    console.log('=== 数据库中的用户列表 ===');
    console.log('总用户数:', rows.length);
    console.log('');
    
    if (rows.length === 0) {
      console.log('没有找到任何用户');
    } else {
      rows.forEach((user, index) => {
        console.log(`用户 ${index + 1}:`);
        columnNames.forEach(col => {
          console.log(`  ${col}: ${user[col] !== null && user[col] !== undefined ? user[col] : '(空)'}`);
        });
        console.log('');
      });
    }
    
    // 查找管理员用户 - 根据实际列名判断
    const adminUsers = rows.filter(u => {
      // 检查 isAdmin 字段
      if (columnNames.includes('isAdmin') && u.isAdmin === 1) return true;
      // 检查 role 字段
      if (columnNames.includes('role') && (u.role === 'ADMIN' || u.role === 'SUPER_ADMIN')) return true;
      return false;
    });
    
    console.log('=== 管理员用户 ===');
    console.log('管理员数量:', adminUsers.length);
    if (adminUsers.length > 0) {
      adminUsers.forEach((admin, index) => {
        console.log(`管理员 ${index + 1}: ${admin.username || '(无名)'} (ID: ${admin.id})`);
        if (columnNames.includes('isAdmin')) console.log(`  isAdmin: ${admin.isAdmin}`);
        if (columnNames.includes('role')) console.log(`  role: ${admin.role}`);
      });
    } else {
      console.log('没有找到管理员用户');
    }
    
    console.log('\n=== 管理员权限获取方式 ===');
    console.log('根据系统分析，有以下几种方式获取管理员权限：');
    console.log('1. 使用现有的 create-admin.js 脚本创建管理员用户');
    console.log('2. 通过前端界面注册/登录后，由超级管理员授予权限');
    console.log('3. 直接使用数据库操作设置用户权限');
    console.log('\n详细说明：');
    console.log('- 系统使用 JWT 认证，管理员权限由 isAdmin 字段和 role 字段共同控制');
    console.log('- 超级管理员 (SUPER_ADMIN) 可以授予/撤销其他用户的管理员权限');
    console.log('- 管理员 (ADMIN) 可以访问管理功能，如配置自动回复规则');
    console.log('\n=== 具体操作步骤 ===');
    console.log('方法一：使用 create-admin.js 脚本');
    console.log('  1. 设置环境变量: set ADMIN_PASSWORD=你的密码');
    console.log('  2. 运行: node create-admin.js');
    console.log('  3. 使用用户名 "admin" 和设置的密码登录');
    console.log('\n方法二：通过 API 授予权限');
    console.log('  1. 使用现有用户登录获取 JWT token');
    console.log('  2. 调用 POST /api/auth/admin/grant 接口，传递 userId 参数');
    console.log('  3. 需要超级管理员权限才能执行此操作');
    
    db.close();
  });
});