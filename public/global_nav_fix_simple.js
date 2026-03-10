// 简单安全的导航栏修复脚本
console.log('🔧 加载导航栏修复脚本...');

// 等待页面完全加载
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initNavFix);
} else {
    initNavFix();
}

function initNavFix() {
    console.log('🎯 初始化导航栏修复');
    
    try {
        // 获取所有导航栏按钮
        const buttons = document.querySelectorAll('.header-tab');
        console.log('找到按钮数量:', buttons.length);
        
        if (buttons.length === 0) {
            console.warn('未找到导航栏按钮，可能页面结构不同');
            return;
        }
        
        // 修复每个按钮
        buttons.forEach((button, index) => {
            fixButton(button, index);
        });
        
        console.log('✅ 导航栏修复完成');
        
    } catch (error) {
        console.error('❌ 导航栏修复失败:', error);
        console.error('错误详情:', error.message);
    }
}

function fixButton(button, index) {
    const buttonText = button.textContent.trim();
    const originalOnclick = button.getAttribute('onclick');
    
    console.log(`按钮 ${index + 1}: "${buttonText}"`);
    
    // 设置当前页面的激活状态
    setActiveState(button);
    
    // 添加点击事件
    button.addEventListener('click', function(event) {
        console.log(`点击按钮: "${buttonText}"`);
        
        // 更新激活状态
        document.querySelectorAll('.header-tab').forEach(btn => {
            btn.classList.remove('active');
        });
        button.classList.add('active');
        
        // 执行跳转
        if (originalOnclick) {
            executeNavigation(originalOnclick, buttonText);
        }
        
        // 防止默认行为冲突
        event.preventDefault();
        event.stopPropagation();
    });
}

function setActiveState(button) {
    const currentPage = window.location.pathname.split('/').pop();
    const buttonText = button.textContent.trim();
    
    // 简单的页面映射
    const pageMap = {
        '会话': 'chat.html',
        '订单': 'orders.html',
        '自动回复': 'auto-reply.html',
        '设置': 'settings.html',
        '系统日志': 'system-logs.html',
        '用户管理': 'user-management.html',
        '渠道设置': 'channel-settings.html'
    };
    
    if (pageMap[buttonText] === currentPage) {
        button.classList.add('active');
        console.log(`  按钮 "${buttonText}" 设置为激活状态`);
    }
}

function executeNavigation(onclickCode, buttonText) {
    console.log(`  执行跳转: ${buttonText}`);
    console.log(`  原始代码: ${onclickCode}`);
    
    if (onclickCode.includes('location.href')) {
        try {
            // 提取跳转目标
            const match = onclickCode.match(/location\.href\s*=\s*['"]([^'"]+)['"]/);
            if (match) {
                const targetPage = match[1];
                console.log(`  跳转到: ${targetPage}`);
                
                // 延迟跳转，让用户看到反馈
                setTimeout(() => {
                    window.location.href = targetPage;
                }, 100);
                return;
            }
        } catch (error) {
            console.error(`  解析跳转目标失败: ${error.message}`);
        }
    }
    
    console.log(`  无法执行跳转`);
}

// 添加简单的样式增强
try {
    const style = document.createElement('style');
    style.textContent = `
        .header-tab {
            transition: all 0.2s ease;
        }
        .header-tab.active {
            background-color: #3b82f6 !important;
            color: white !important;
            font-weight: 600;
        }
        .header-tab:hover {
            background-color: #f1f5f9;
            transform: translateY(-1px);
        }
    `;
    document.head.appendChild(style);
    console.log('🎨 导航栏样式已增强');
} catch (error) {
    console.warn('样式添加失败:', error.message);
}

console.log('📋 修复脚本加载完成，等待页面初始化...');