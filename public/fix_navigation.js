// 导航栏修复脚本
document.addEventListener('DOMContentLoaded', function() {
    console.log('🦾 加载导航栏修复脚本...');
    
    // 获取所有导航栏按钮
    const navButtons = document.querySelectorAll('.header-tab');
    console.log(`找到 ${navButtons.length} 个导航栏按钮`);
    
    // 为每个按钮添加强化的点击处理
    navButtons.forEach((button, index) => {
        // 保存原始onclick
        const originalOnclick = button.getAttribute('onclick');
        const buttonText = button.textContent.trim();
        
        console.log(`按钮 ${index + 1}: "${buttonText}"`);
        console.log(`  原始onclick: ${originalOnclick}`);
        
        // 移除所有现有的事件监听器
        const newButton = button.cloneNode(true);
        button.parentNode.replaceChild(newButton, button);
        
        // 为新按钮添加事件处理
        newButton.addEventListener('click', function(e) {
            console.log(`🎯 点击导航栏按钮: "${buttonText}"`);
            
            // 如果有原始onclick，执行它
            if (originalOnclick) {
                console.log(`  执行原始onclick: ${originalOnclick}`);
                
                // 安全地执行原始onclick
                try {
                    if (originalOnclick.includes('location.href')) {
                        // 直接执行location.href
                        const hrefMatch = originalOnclick.match(/location\.href\s*=\s*['"]([^'"]+)['"]/);
                        if (hrefMatch) {
                            const targetPage = hrefMatch[1];
                            console.log(`  跳转到: ${targetPage}`);
                            window.location.href = targetPage;
                            return;
                        }
                    }
                    
                    // 其他情况，使用eval（小心使用）
                    eval(originalOnclick);
                } catch (error) {
                    console.error(`  执行onclick失败: ${error.message}`);
                }
            }
            
            // 更新激活状态
            navButtons.forEach(btn => btn.classList.remove('active'));
            newButton.classList.add('active');
            console.log(`  按钮 "${buttonText}" 已激活`);
        });
        
        // 检查当前页面，设置正确的激活状态
        const currentPage = window.location.pathname.split('/').pop();
        if (currentPage === 'chat.html' && buttonText === '会话') {
            newButton.classList.add('active');
            console.log(`  设置"会话"按钮为激活状态`);
        }
    });
    
    // 检查按钮跳转的目标页面是否存在
    console.log('\n🔍 检查目标页面:');
    const pageTargets = ['orders.html', 'auto-reply.html', 'settings.html', 'system-logs.html', 'user-management.html'];
    pageTargets.forEach(page => {
        // 模拟检查页面是否存在
        fetch(page, { method: 'HEAD' })
            .then(response => {
                console.log(`  ${page}: ✅ 存在 (${response.status})`);
            })
            .catch(error => {
                console.log(`  ${page}: ❌ 无法访问 (${error.message})`);
            });
    });
    
    console.log('\n✅ 导航栏修复完成');
    console.log('🎮 现在可以点击导航栏按钮测试功能');
});

// 添加一个简单的状态指示器
const style = document.createElement('style');
style.textContent = `
    .header-tab {
        transition: all 0.3s ease;
    }
    .header-tab.active {
        background-color: #3b82f6;
        color: white;
        box-shadow: 0 2px 8px rgba(59, 130, 246, 0.4);
        font-weight: 600;
    }
    .header-tab:hover {
        transform: translateY(-2px);
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
    }
`;
document.head.appendChild(style);