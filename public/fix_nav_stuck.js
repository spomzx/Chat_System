// 修复导航栏按钮点击后卡住的问题
console.log('🔧 加载防卡导航栏修复...');

// 记录按钮点击历史
let clickHistory = [];

// 安全的修复函数
function safeFixNavigation() {
    try {
        console.log('🎯 开始修复导航栏按钮卡住问题...');
        
        const buttons = document.querySelectorAll('.header-tab');
        console.log(`找到 ${buttons.length} 个按钮`);
        
        if (buttons.length === 0) {
            console.warn('⚠️ 未找到导航栏按钮');
            return;
        }
        
        // 修复每个按钮
        buttons.forEach((button, index) => {
            fixSingleButton(button, index);
        });
        
        // 添加全局事件监听器，捕获可能的错误
        window.addEventListener('error', function(event) {
            console.error('🚨 捕获到全局错误:', event.error);
            console.error('错误位置:', event.filename, '第', event.lineno, '行');
            
            // 如果是导航栏相关的错误，尝试重新修复
            if (event.error && event.error.message && 
                (event.error.message.includes('header-tab') || 
                 event.error.message.includes('导航栏') ||
                 event.error.message.includes('onclick'))) {
                console.log('🔄 检测到导航栏相关错误，尝试重新修复...');
                setTimeout(safeFixNavigation, 100);
            }
        });
        
        console.log('✅ 防卡导航栏修复完成');
        
    } catch (error) {
        console.error('❌ 修复过程中出错:', error);
        console.error('错误详情:', error.message);
    }
}

function fixSingleButton(button, index) {
    const buttonText = button.textContent.trim();
    const originalOnclick = button.getAttribute('onclick');
    
    console.log(`修复按钮 ${index + 1}: "${buttonText}"`);
    
    // 保存原始按钮信息
    const buttonId = `nav-btn-${index}-${Date.now()}`;
    button.dataset.navId = buttonId;
    
    // 移除所有现有的事件监听器（安全方式）
    const newButton = button.cloneNode(true);
    button.parentNode.replaceChild(newButton, button);
    
    // 设置当前页面激活状态
    updateButtonState(newButton);
    
    // 添加防错的点击事件
    newButton.addEventListener('click', function(event) {
        handleButtonClick(event, newButton, buttonText, originalOnclick, buttonId);
    }, { once: false }); // 确保不是一次性监听器
    
    // 添加额外的鼠标事件，确保按钮不会卡住
    newButton.addEventListener('mousedown', () => {
        newButton.style.opacity = '0.8';
        newButton.style.transform = 'scale(0.98)';
    });
    
    newButton.addEventListener('mouseup', () => {
        newButton.style.opacity = '';
        newButton.style.transform = '';
    });
    
    newButton.addEventListener('mouseleave', () => {
        newButton.style.opacity = '';
        newButton.style.transform = '';
    });
}

function updateButtonState(button) {
    const currentPage = window.location.pathname.split('/').pop();
    const buttonText = button.textContent.trim();
    
    // 页面映射
    const pageMap = {
        '会话': 'chat.html',
        '订单': 'orders.html',
        '自动回复': 'auto-reply.html',
        '渠道设置': 'channel-settings.html',
        '设置': 'settings.html',
        '系统日志': 'system-logs.html',
        '用户管理': 'user-management.html'
    };
    
    // 移除所有按钮的激活状态
    document.querySelectorAll('.header-tab').forEach(btn => {
        btn.classList.remove('active');
    });
    
    // 设置当前页面对应的按钮为激活状态
    if (pageMap[buttonText] === currentPage) {
        button.classList.add('active');
        console.log(`  设置"${buttonText}"为激活状态`);
    }
}

function handleButtonClick(event, button, buttonText, originalOnclick, buttonId) {
    event.preventDefault();
    event.stopImmediatePropagation(); // 阻止其他事件监听器
    
    console.log(`🎯 点击按钮: "${buttonText}" (ID: ${buttonId})`);
    console.log(`  时间: ${new Date().toLocaleTimeString()}`);
    
    // 记录点击历史
    clickHistory.push({
        button: buttonText,
        time: new Date().toISOString(),
        page: window.location.pathname
    });
    
    // 限制历史记录长度
    if (clickHistory.length > 10) {
        clickHistory.shift();
    }
    
    // 更新所有按钮状态
    document.querySelectorAll('.header-tab').forEach(btn => {
        btn.classList.remove('active');
    });
    button.classList.add('active');
    
    // 添加视觉反馈
    button.style.boxShadow = '0 0 0 3px rgba(59, 130, 246, 0.3)';
    setTimeout(() => {
        button.style.boxShadow = '';
    }, 300);
    
    // 执行跳转
    if (originalOnclick && originalOnclick.includes('location.href')) {
        try {
            const match = originalOnclick.match(/location\.href\s*=\s*['"]([^'"]+)['"]/);
            if (match) {
                const targetPage = match[1];
                console.log(`  跳转到: ${targetPage}`);
                
                // 验证目标页面
                checkPageExists(targetPage).then(exists => {
                    if (exists) {
                        console.log(`  ✅ 页面存在，准备跳转`);
                        setTimeout(() => {
                            console.log(`  🚀 执行跳转: ${targetPage}`);
                            window.location.href = targetPage;
                        }, 150); // 给用户看到反馈的时间
                    } else {
                        console.log(`  ❌ 页面不存在或无法访问: ${targetPage}`);
                        alert(`页面 ${targetPage} 不存在，无法跳转`);
                        
                        // 恢复按钮状态
                        setTimeout(() => {
                            updateButtonState(button);
                        }, 100);
                    }
                });
            } else {
                console.error(`  无法解析跳转目标: ${originalOnclick}`);
            }
        } catch (error) {
            console.error(`  跳转执行出错: ${error.message}`);
            
            // 尝试直接跳转（最后的手段）
            try {
                eval(originalOnclick);
            } catch (evalError) {
                console.error(`  备用跳转也失败: ${evalError.message}`);
            }
        }
    } else {
        console.log(`  按钮没有跳转目标`);
    }
    
    // 防止按钮被卡住：3秒后强制重置状态
    setTimeout(() => {
        if (button.disabled) {
            console.log(`🔄 检测到按钮被禁用，强制重置: "${buttonText}"`);
            button.disabled = false;
            button.style.opacity = '';
            button.style.cursor = 'pointer';
        }
    }, 3000);
}

// 检查页面是否存在
async function checkPageExists(url) {
    try {
        const response = await fetch(url, { method: 'HEAD', cache: 'no-cache' });
        return response.ok;
    } catch (error) {
        console.log(`  检查页面失败: ${error.message}`);
        return false;
    }
}

// 添加防卡样式
const style = document.createElement('style');
style.textContent = `
    .header-tab {
        transition: all 0.2s ease !important;
        cursor: pointer !important;
        user-select: none !important;
        -webkit-user-select: none !important;
    }
    
    .header-tab:active {
        transform: scale(0.95) !important;
    }
    
    .header-tab.active {
        background-color: #3b82f6 !important;
        color: white !important;
        font-weight: 600 !important;
        position: relative !important;
    }
    
    .header-tab.active::after {
        content: '' !important;
        position: absolute !important;
        bottom: -2px !important;
        left: 15% !important;
        right: 15% !important;
        height: 3px !important;
        background: white !important;
        border-radius: 2px !important;
    }
    
    /* 防止按钮被禁用 */
    .header-tab[disabled] {
        opacity: 0.5 !important;
        cursor: not-allowed !important;
    }
`;
document.head.appendChild(style);
console.log('🎨 防卡样式已添加');

// 页面加载后执行修复
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', safeFixNavigation);
} else {
    safeFixNavigation();
}

// 定期检查按钮状态
setInterval(() => {
    const disabledButtons = document.querySelectorAll('.header-tab[disabled]');
    if (disabledButtons.length > 0) {
        console.log(`⚠️ 发现 ${disabledButtons.length} 个被禁用的按钮，尝试修复...`);
        disabledButtons.forEach(btn => {
            btn.disabled = false;
            btn.style.cursor = 'pointer';
        });
    }
}, 5000);

console.log('📋 防卡导航栏修复脚本加载完成');
console.log('🎮 现在按钮应该有更好的防卡保护');