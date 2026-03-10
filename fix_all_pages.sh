#!/bin/bash

echo "🔧 开始修复所有页面的导航栏问题..."

# 列出所有需要修复的HTML文件
HTML_FILES=(
    "public/chat.html"
    "public/orders.html" 
    "public/auto-reply.html"
    "public/settings.html"
    "public/system-logs.html"
    "public/user-management.html"
    "public/channel-settings.html"
)

# 创建全局修复脚本
cat > public/global_nav_fix.js << 'EOF'
// 全局导航栏修复脚本 - 自动添加到所有页面
console.log('🔄 全局导航栏修复脚本已加载');

document.addEventListener('DOMContentLoaded', function() {
    const buttons = document.querySelectorAll('.header-tab');
    console.log(`修复 ${buttons.length} 个导航栏按钮`);
    
    buttons.forEach(button => {
        const text = button.textContent.trim();
        const onclick = button.getAttribute('onclick');
        
        // 移除现有事件监听器
        const newButton = button.cloneNode(true);
        button.parentNode.replaceChild(newButton, button);
        
        // 设置激活状态
        const currentPage = location.pathname.split('/').pop();
        if ((text === '会话' && currentPage === 'chat.html') ||
            (text === '订单' && currentPage === 'orders.html') ||
            (text === '自动回复' && currentPage === 'auto-reply.html') ||
            (text === '设置' && currentPage === 'settings.html') ||
            (text === '系统日志' && currentPage === 'system-logs.html') ||
            (text === '用户管理' && currentPage === 'user-management.html') ||
            (text === '渠道设置' && currentPage === 'channel-settings.html')) {
            newButton.classList.add('active');
        }
        
        // 添加点击事件
        newButton.addEventListener('click', function(e) {
            e.preventDefault();
            
            // 更新激活状态
            buttons.forEach(btn => btn.classList.remove('active'));
            newButton.classList.add('active');
            
            // 执行跳转
            if (onclick && onclick.includes('location.href')) {
                const match = onclick.match(/location\.href\s*=\s*['"]([^'"]+)['"]/);
                if (match) {
                    console.log(`跳转到: ${match[1]}`);
                    location.href = match[1];
                }
            }
        });
    });
    
    console.log('✅ 导航栏修复完成');
});
EOF

echo "✅ 全局修复脚本已创建"

# 为每个页面添加修复脚本
for file in "${HTML_FILES[@]}"; do
    if [ -f "$file" ]; then
        echo "处理: $file"
        
        # 检查是否已经有修复脚本
        if grep -q "global_nav_fix.js" "$file"; then
            echo "  ⚠️ 已包含修复脚本，跳过"
        else
            # 在</head>前添加修复脚本
            sed -i 's|<script src="chat.js?v=20260306-9" defer></script>|<script src="chat.js?v=20260306-9" defer></script>\n  <script src="global_nav_fix.js" defer></script>|' "$file"
            echo "  ✅ 已添加修复脚本"
        fi
    else
        echo "  ❌ 文件不存在: $file"
    fi
done

echo "🎉 所有页面修复完成！"
echo "📋 修复的页面:"
for file in "${HTML_FILES[@]}"; do
    if [ -f "$file" ]; then
        echo "  - $file"
    fi
done

echo ""
echo "🚀 现在可以测试导航栏功能了！"