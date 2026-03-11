// 检查静态文件服务是否正常工作
const http = require('http');
const fs = require('fs');
const path = require('path');

const port = 4000;
const publicDir = path.join(__dirname, 'public');

console.log('🔄 检查静态文件服务...');
console.log('端口:', port);
console.log('静态文件目录:', publicDir);

// 检查目录是否存在
if (!fs.existsSync(publicDir)) {
    console.error('❌ 静态文件目录不存在:', publicDir);
    process.exit(1);
}

// 检查关键文件是否存在
const importantFiles = ['chat.html', 'chat.css', 'chat.js', 'config.js'];
importantFiles.forEach(file => {
    const filePath = path.join(publicDir, file);
    if (fs.existsSync(filePath)) {
        console.log(`✅ ${file}: 存在`);
    } else {
        console.log(`❌ ${file}: 不存在`);
    }
});

// 创建简单的静态文件服务器进行测试
const server = http.createServer((req, res) => {
    const filePath = req.url === '/' ? '/chat.html' : req.url;
    const fullPath = path.join(publicDir, filePath);
    
    fs.readFile(fullPath, (err, data) => {
        if (err) {
            res.writeHead(404);
            res.end('文件未找到: ' + filePath);
            console.log(`❌ 无法读取文件: ${filePath}`, err.message);
            return;
        }
        
        let contentType = 'text/html';
        if (filePath.endsWith('.css')) contentType = 'text/css';
        if (filePath.endsWith('.js')) contentType = 'application/javascript';
        
        res.writeHead(200, { 'Content-Type': contentType });
        res.end(data);
        console.log(`✅ 成功提供文件: ${filePath}`);
    });
});

server.on('error', (err) => {
    console.error('❌ 服务器启动失败:', err.message);
    console.log('可能原因:');
    console.log('1. 端口4000已被占用');
    console.log('2. 权限不足');
    console.log('3. 其他进程正在使用端口');
});

// 尝试启动服务器
server.listen(port, () => {
    console.log(`\n🌐 测试服务器启动成功: http://localhost:${port}`);
    console.log(`📄 可以访问: http://localhost:${port}/chat.html`);
    
    // 5秒后自动关闭
    setTimeout(() => {
        console.log('\n🔒 关闭测试服务器');
        server.close();
        process.exit(0);
    }, 5000);
});