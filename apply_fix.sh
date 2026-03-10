#!/bin/bash

echo "🔧 应用导航栏防卡修复到所有页面..."

# HTML文件列表
PAGES=(
    "chat.html"
    "orders.html"
    "auto-reply.html"
    "settings.html"
    "system-logs.html"
    "user-management.html"
    "channel-settings.html"
)

# 为每个页面添加修复脚本
for page in "${PAGES[@]}"; do
    if [ -f "public/$page" ]; then
        echo "处理: $page"
        
        # 检查是否已经有修复脚本
        if grep -q "fix_nav_stuck.js" "public/$page"; then
            echo "  ⚠️ 已有修复脚本，跳过"
        else
            # 在chat.js之后添加修复脚本
            sed -i 's|<script src="chat.js[^"]*" defer></script>|<script src="chat.js?v=20260306-9" defer></script>\n  <script src="fix_nav_stuck.js" defer></script>|' "public/$page"
            echo "  ✅ 已添加防卡修复脚本"
        fi
    else
        echo "  ❌ 文件不存在: public/$page"
    fi
done

echo ""
echo "🎉 修复已应用到以下页面:"
for page in "${PAGES[@]}"; do
    if [ -f "public/$page" ]; then
        echo "  - $page"
    fi
done

echo ""
echo "🚀 现在刷新页面测试导航栏按钮是否还会卡住"