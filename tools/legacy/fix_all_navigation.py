#!/usr/bin/env python3
"""
批量修复所有页面的导航栏问题
为所有HTML文件添加全局导航栏修复脚本
"""

import os
import re
import sys

def find_html_files(directory):
    """查找所有HTML文件"""
    html_files = []
    for root, dirs, files in os.walk(directory):
        for file in files:
            if file.endswith('.html'):
                html_files.append(os.path.join(root, file))
    return html_files

def add_nav_fix_to_file(filepath):
    """为单个文件添加导航栏修复脚本"""
    try:
        with open(filepath, 'r', encoding='utf-8') as f:
            content = f.read()
        
        # 检查是否已经有修复脚本
        if 'global_nav_fix.js' in content:
            print(f"  ✓ {os.path.basename(filepath)}: 已有修复脚本")
            return False
        
        # 在head部分添加修复脚本（在chat.js之后）
        pattern = r'(<script src="chat\.js[^"]*" defer></script>\s*\n)'
        replacement = r'\1  <script src="global_nav_fix.js" defer></script>\n'
        
        new_content = re.sub(pattern, replacement, content)
        
        if new_content != content:
            with open(filepath, 'w', encoding='utf-8') as f:
                f.write(new_content)
            print(f"  ✓ {os.path.basename(filepath)}: 已添加修复脚本")
            return True
        else:
            # 如果模式没匹配上，尝试其他位置
            if '</head>' in content:
                new_content = content.replace('</head>', '  <script src="global_nav_fix.js" defer></script>\n</head>')
                with open(filepath, 'w', encoding='utf-8') as f:
                    f.write(new_content)
                print(f"  ✓ {os.path.basename(filepath)}: 在</head>前添加修复脚本")
                return True
            else:
                print(f"  ✗ {os.path.basename(filepath)}: 无法找到合适的位置")
                return False
                
    except Exception as e:
        print(f"  ✗ {os.path.basename(filepath)}: 处理失败 - {e}")
        return False

def create_global_fix_script(directory):
    """创建全局修复脚本"""
    fix_script = """// 全局导航栏修复脚本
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
                const match = originalOnclick.match(/location\\.href\\s*=\\s*['"]([^'"]+)['"]/);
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
"""
    
    script_path = os.path.join(directory, 'public', 'global_nav_fix.js')
    with open(script_path, 'w', encoding='utf-8') as f:
        f.write(fix_script)
    
    print(f"📁 已创建全局修复脚本: {script_path}")
    return True

def main():
    # 设置工作目录
    base_dir = os.path.dirname(os.path.abspath(__file__))
    public_dir = os.path.join(base_dir, 'public')
    
    if not os.path.exists(public_dir):
        print(f"❌ 找不到public目录: {public_dir}")
        return
    
    print("🚀 开始批量修复所有页面的导航栏问题...")
    print(f"📁 工作目录: {base_dir}")
    print("-" * 50)
    
    # 1. 创建全局修复脚本
    print("1. 创建全局修复脚本...")
    create_global_fix_script(base_dir)
    
    # 2. 查找所有HTML文件
    print("\n2. 查找HTML文件...")
    html_files = find_html_files(public_dir)
    print(f"   找到 {len(html_files)} 个HTML文件")
    
    # 3. 为每个文件添加修复脚本
    print("\n3. 为每个文件添加修复脚本...")
    fixed_count = 0
    for filepath in html_files:
        if add_nav_fix_to_file(filepath):
            fixed_count += 1
    
    # 4. 显示结果
    print("\n" + "=" * 50)
    print("🎉 修复完成!")
    print(f"✅ 处理的文件: {fixed_count}/{len(html_files)}")
    print("\n📋 修复的页面包括:")
    for filepath in html_files:
        filename = os.path.basename(filepath)
        print(f"  - {filename}")
    
    print("\n🔧 修复内容包括:")
    print("  1. 添加全局导航栏修复脚本 (global_nav_fix.js)")
    print("  2. 智能激活状态管理")
    print("  3. 可靠的跨页面导航")
    print("  4. 视觉反馈增强")
    
    print("\n🚀 现在可以测试所有页面的导航栏功能了！")

if __name__ == '__main__':
    main()