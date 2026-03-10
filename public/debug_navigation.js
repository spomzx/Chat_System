// 导航栏调试脚本
console.log('🔍 开始调试导航栏问题...');
console.log('当前URL:', window.location.href);
console.log('APP_CONFIG:', window.APP_CONFIG);

// 检查导航栏按钮
const navButtons = document.querySelectorAll('.header-tab');
console.log('导航栏按钮数量:', navButtons.length);

// 测试按钮点击
navButtons.forEach((btn, index) => {
    console.log(`按钮 ${index + 1}: "${btn.textContent}"`);
    console.log(`  onclick: ${btn.getAttribute('onclick')}`);
    console.log(`  data-tab: ${btn.getAttribute('data-tab')}`);
    console.log(`  href: ${btn.getAttribute('href')}`);
    
    // 检查是否有绑定事件
    const hasClickHandler = btn.onclick || btn.getAttribute('onclick');
    console.log(`  是否有点击处理器: ${!!hasClickHandler}`);
});

// 测试API调用
console.log('\n🔄 测试API连接...');
fetch(window.APP_CONFIG.API_BASE + '/health')
    .then(response => {
        console.log('API健康检查状态:', response.status, response.statusText);
        return response.text();
    })
    .then(text => {
        console.log('API响应:', text);
    })
    .catch(error => {
        console.error('❌ API连接失败:', error.message);
        console.log('尝试其他API端点...');
        
        // 尝试其他端点
        const endpoints = ['/', '/api/health', '/api/status'];
        endpoints.forEach(endpoint => {
            fetch(window.APP_CONFIG.API_BASE + endpoint)
                .then(res => console.log(`${endpoint}: ${res.status}`))
                .catch(err => console.log(`${endpoint}: 失败 - ${err.message}`));
        });
    });

// 检查全局事件监听器
console.log('\n🎯 检查事件监听器...');
const checkEventListeners = () => {
    // 这需要浏览器控制台的特殊API
    console.log('请在浏览器控制台执行:');
    console.log('1. getEventListeners(document.querySelector(".header-tab"))');
    console.log('2. 检查Console是否有JavaScript错误');
};

// 自动运行一些测试
setTimeout(() => {
    console.log('\n🧪 运行自动化测试...');
    
    // 测试第一个按钮
    const firstButton = document.querySelector('.header-tab');
    if (firstButton) {
        console.log('测试点击第一个按钮:', firstButton.textContent);
        
        // 模拟点击
        const clickEvent = new MouseEvent('click', {
            view: window,
            bubbles: true,
            cancelable: true
        });
        
        firstButton.dispatchEvent(clickEvent);
        console.log('点击事件已触发');
    }
}, 1000);

console.log('\n📋 调试建议:');
console.log('1. 打开浏览器开发者工具 (F12)');
console.log('2. 查看Console标签页的错误信息');
console.log('3. 查看Network标签页的API请求');
console.log('4. 检查是否有JavaScript错误阻止执行');