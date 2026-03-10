// 最小化安全导航栏修复 - 避免任何可能的错误
(function() {
    'use strict';
    
    console.log('🔧 加载最小化导航栏修复...');
    
    // 等待DOM完全加载
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        setTimeout(init, 100);
    }
    
    function init() {
        console.log('🔄 初始化导航栏修复');
        
        try {
            // 获取按钮
            const buttons = document.getElementsByClassName('header-tab');
            console.log('找到按钮数量:', buttons.length);
            
            // 转换为数组处理
            const buttonArray = Array.from(buttons);
            
            // 修复每个按钮
            for (let i = 0; i < buttonArray.length; i++) {
                safeFixButton(buttonArray[i], i);
            }
            
            console.log('✅ 最小化修复完成');
            
        } catch (error) {
            console.error('初始化失败:', error.name, '-', error.message);
            console.error('错误堆栈:', error.stack);
        }
    }
    
    function safeFixButton(button, index) {
        try {
            const buttonText = button.textContent || button.innerText || '';
            const originalClick = button.getAttribute('onclick');
            
            console.log(`处理按钮 ${index + 1}: "${buttonText.trim()}"`);
            
            // 保存原始信息
            button.dataset.originalOnclick = originalClick || '';
            button.dataset.buttonIndex = index;
            
            // 设置当前页面的激活状态
            setCurrentPageActive(button);
            
            // 移除所有现有的事件监听器（安全方式）
            const newButton = button.cloneNode(true);
            button.parentNode.replaceChild(newButton, button);
            
            // 添加新的点击事件
            newButton.addEventListener('click', function(event) {
                handleSafeClick(event, newButton);
            });
            
        } catch (error) {
            console.error(`修复按钮 ${index + 1} 失败:`, error.message);
        }
    }
    
    function setCurrentPageActive(button) {
        try {
            const currentPage = window.location.pathname.split('/').pop();
            const buttonText = (button.textContent || button.innerText || '').trim();
            
            // 简单的页面映射
            const pageMap = {
                '会话': 'chat.html',
                '自动回复': 'auto-reply.html',
                '设置': 'settings.html',
                '系统日志': 'system-logs.html',
                '用户管理': 'user-management.html'
            };
            
            // 移除所有激活状态
            const allButtons = document.getElementsByClassName('header-tab');
            for (let i = 0; i < allButtons.length; i++) {
                allButtons[i].classList.remove('active');
            }
            
            // 设置当前页面的激活状态
            if (pageMap[buttonText] === currentPage) {
                button.classList.add('active');
            }
            
        } catch (error) {
            console.error('设置激活状态失败:', error.message);
        }
    }
    
    function handleSafeClick(event, button) {
        event.preventDefault();
        event.stopPropagation();
        
        try {
            const buttonText = (button.textContent || button.innerText || '').trim();
            const originalClick = button.dataset.originalOnclick;
            
            console.log('点击按钮:', buttonText);
            
            // 更新激活状态
            const allButtons = document.getElementsByClassName('header-tab');
            for (let i = 0; i < allButtons.length; i++) {
                allButtons[i].classList.remove('active');
            }
            button.classList.add('active');
            
            // 执行跳转
            if (originalClick && typeof originalClick === 'string') {
                if (originalClick.includes('location.href')) {
                    // 提取跳转目标
                    const match = originalClick.match(/location\.href\s*=\s*['"]([^'"]+)['"]/);
                    if (match && match[1]) {
                        const targetPage = match[1];
                        console.log('跳转到:', targetPage);
                        
                        // 延迟跳转，让用户看到反馈
                        setTimeout(function() {
                            window.location.href = targetPage;
                        }, 200);
                        return;
                    }
                }
            }
            
            console.log('没有有效的跳转目标');
            
        } catch (error) {
            console.error('点击处理失败:', error.name, '-', error.message);
            console.error('错误堆栈:', error.stack);
        }
    }
    
    // 添加基本样式
    try {
        const style = document.createElement('style');
        style.textContent = `
            .header-tab {
                cursor: pointer;
                transition: background-color 0.2s;
            }
            .header-tab.active {
                background-color: #3b82f6;
                color: white;
            }
        `;
        document.head.appendChild(style);
        console.log('🎨 基本样式已添加');
    } catch (error) {
        console.warn('添加样式失败:', error.message);
    }
    
    console.log('📋 最小化修复脚本加载完成');
    
})();