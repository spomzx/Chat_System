// 全局导航栏修复脚本
console.log('🔧 加载全局导航栏修复...');

document.addEventListener('DOMContentLoaded', function() {
    console.log('🎯 修复所有页面的导航栏...');
    
    // 获取当前页面
    const currentPage = window.location.pathname.split('/').pop() || 'chat.html';
    console.log('当前页面:', currentPage);
    
    // 按钮到页面的映射
    const buttonPageMap = {
        '会话': 'chat.html',
        '订单': 'orders.html',
        '自动回复': 'auto-reply.html',
        '渠道设置': 'channel-settings.html',
        '设置': 'settings.html',
        '系统日志': 'system-logs.html',
        '用户管理': 'user-management.html'
    };
    
    // 修复所有导航栏按钮
    const buttons = document.querySelectorAll('.header-tab');
    console.log(`找到 ${buttons.length} 个导航栏按钮`);
    
    buttons.forEach((button, index) => {
        const buttonText = button.textContent.trim();
        const originalOnclick = button.getAttribute('onclick');
        
        // 清除现有事件监听器
        const newButton = button.cloneNode(true);
        button.parentNode.replaceChild(newButton, button);
        
        // 设置激活状态
        if (buttonPageMap[buttonText] === currentPage) {
            newButton.classList.add('active');
            console.log(`  按钮"${buttonText}"设置为激活状态`);
        }
        
        // 添加新的点击事件
        newButton.addEventListener('click', function(e) {
            e.preventDefault();
            e.stopPropagation();
            
            console.log(`🎯 点击: "${buttonText}"`);
            
            // 更新激活状态
            buttons.forEach(btn => btn.classList.remove('active'));
            newButton.classList.add('active');
            
            // 执行跳转
            if (originalOnclick && originalOnclick.includes('location.href')) {
                const match = originalOnclick.match(/location\.href\s*=\s*['"]([^'"]+)['"]/);
                if (match) {
                    const targetPage = match[1];
                    console.log(`  跳转到: ${targetPage}`);
                    
                    // 添加一个小的延迟，让用户看到反馈
                    setTimeout(() => {
                        window.location.href = targetPage;
                    }, 50);
                }
            }
        });
        
        // 添加视觉反馈
        newButton.addEventListener('mousedown', () => {
            newButton.style.transform = 'scale(0.95)';
        });
        
        newButton.addEventListener('mouseup', () => {
            newButton.style.transform = '';
        });
        
        newButton.addEventListener('mouseenter', () => {
            newButton.style.boxShadow = '0 2px 8px rgba(0,0,0,0.1)';
        });
        
        newButton.addEventListener('mouseleave', () => {
            newButton.style.boxShadow = '';
        });
    });
    
    console.log('✅ 导航栏修复完成');
});

// 添加导航栏样式增强
const style = document.createElement('style');
style.textContent = \`
    .header-tab {
        transition: all 0.2s ease;
        position: relative;
    }
    
    .header-tab.active {
        background-color: #3b82f6;
        color: white;
        font-weight: 600;
        box-shadow: 0 2px 8px rgba(59, 130, 246, 0.3);
    }
    
    .header-tab.active::after {
        content: '';
        position: absolute;
        bottom: -4px;
        left: 20%;
        right: 20%;
        height: 3px;
        background: white;
        border-radius: 2px;
    }
\`;
document.head.appendChild(style);
console.log('🎨 导航栏样式已增强');
