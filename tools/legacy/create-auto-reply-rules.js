// 使用 Node.js 内置的 fetch API
// 配置
const API_BASE = 'http://localhost:4000/api/v1';
const ADMIN_USERNAME = 'admin';
const ADMIN_PASSWORD = 'admin123'; // 这是默认密码，根据实际情况可能需要调整

// 自动回复规则配置
const AUTO_REPLY_RULES = [
  {
    keyword: 'hello',
    matchPattern: '(?i)(hello|hi|hey|你好|嗨)',
    replyText: '您好！欢迎联系我们。有什么可以帮助您的吗？',
    groupName: '问候语',
    sites: ['all'],
    enabled: true,
    priority: 10
  },
  {
    keyword: 'price',
    matchPattern: '(?i)(价格|多少钱|price|cost|fee)',
    replyText: '我们的产品价格根据型号和配置有所不同。请告诉我们您感兴趣的具体产品，我们将为您提供详细报价。',
    groupName: '价格咨询',
    sites: ['all'],
    enabled: true,
    priority: 5
  },
  {
    keyword: 'support',
    matchPattern: '(?i)(帮助|support|help|客服|人工)',
    replyText: '我们的客服工作时间是周一至周五 9:00-18:00。您也可以留下联系方式，我们会尽快回复您。',
    groupName: '客服支持',
    sites: ['all'],
    enabled: true,
    priority: 8
  },
  {
    keyword: 'order-status',
    matchPattern: '(?i)(订单|状态|order|status|tracking|物流)',
    replyText: '请提供您的订单号，我们可以帮您查询订单状态和物流信息。',
    groupName: '订单查询',
    sites: ['all'],
    enabled: true,
    priority: 7
  },
  {
    keyword: 'return-policy',
    matchPattern: '(?i)(退货|退款|return|refund|exchange|换货)',
    replyText: '我们提供7天无理由退货服务。商品需保持完好，不影响二次销售。具体退货流程请参考我们的退货政策页面。',
    groupName: '退货政策',
    sites: ['all'],
    enabled: true,
    priority: 6
  },
  {
    keyword: 'business-hours',
    matchPattern: '(?i)(营业时间|工作时间|business hours|open|close)',
    replyText: '我们的营业时间是：周一至周五 9:00-18:00，周六 10:00-16:00，周日休息。',
    groupName: '营业时间',
    sites: ['all'],
    enabled: true,
    priority: 9
  },
  {
    keyword: 'contact',
    matchPattern: '(?i)(联系|电话|phone|email|邮箱|地址)',
    replyText: '客服电话：400-123-4567\n电子邮箱：support@example.com\n公司地址：XX市XX区XX路XX号',
    groupName: '联系方式',
    sites: ['all'],
    enabled: true,
    priority: 4
  },
  {
    keyword: 'thanks',
    matchPattern: '(?i)(谢谢|感谢|thanks|thank you|appreciate)',
    replyText: '不客气！很高兴能为您服务。如果还有其他问题，请随时联系我们。',
    groupName: '感谢回复',
    sites: ['all'],
    enabled: true,
    priority: 3
  }
];

async function login() {
  try {
    console.log('正在登录获取token...');
    const response = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        username: ADMIN_USERNAME,
        password: ADMIN_PASSWORD
      })
    });
    
    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`登录失败: ${response.status} ${response.statusText} - ${errorText}`);
    }
    
    console.log('登录成功！');
    
    // 从响应中获取token（通常存储在cookie中或响应体中）
    // 根据实际API响应调整
    const cookies = response.headers.get('set-cookie');
    if (cookies) {
      const cookieArray = Array.isArray(cookies) ? cookies : [cookies];
      const authCookie = cookieArray.find(c => c.includes('auth_token') || c.includes('token'));
      if (authCookie) {
        return authCookie.split(';')[0];
      }
    }
    
    // 如果token在响应体中
    const responseData = await response.json();
    if (responseData && responseData.token) {
      return `Bearer ${responseData.token}`;
    }
    
    console.log('警告：未找到token，尝试使用cookie');
    return null;
  } catch (error) {
    console.error('登录失败:', error.message);
    return null;
  }
}

async function createAutoReplyRule(rule, authToken) {
  try {
    console.log(`正在创建规则: ${rule.keyword}`);
    
    const headers = {
      'Content-Type': 'application/json'
    };
    
    // 根据token类型设置认证头
    if (authToken) {
      if (authToken.startsWith('Bearer')) {
        headers.Authorization = authToken;
      } else {
        headers.Cookie = authToken;
      }
    }
    
    const response = await fetch(`${API_BASE}/auto-reply`, {
      method: 'POST',
      headers,
      body: JSON.stringify(rule)
    });
    
    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`创建失败: ${response.status} ${response.statusText} - ${errorText}`);
    }
    
    const responseData = await response.json();
    console.log(`规则 "${rule.keyword}" 创建成功！ID: ${responseData.id}`);
    return responseData;
  } catch (error) {
    console.error(`创建规则 "${rule.keyword}" 失败:`, error.message);
    return null;
  }
}

async function main() {
  console.log('=== 开始配置自动回复规则 ===\n');
  
  // 1. 登录获取token
  const authToken = await login();
  if (!authToken) {
    console.log('警告：未能获取认证token，尝试直接创建规则（可能需要已登录的会话）');
  }
  
  // 2. 创建自动回复规则
  console.log('\n=== 创建自动回复规则 ===');
  const results = [];
  
  for (const rule of AUTO_REPLY_RULES) {
    const result = await createAutoReplyRule(rule, authToken);
    results.push({
      keyword: rule.keyword,
      success: !!result,
      id: result?.id
    });
    
    // 避免请求过快
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  
  // 3. 显示结果
  console.log('\n=== 创建结果汇总 ===');
  const successCount = results.filter(r => r.success).length;
  const failCount = results.filter(r => !r.success).length;
  
  console.log(`成功: ${successCount} 条`);
  console.log(`失败: ${failCount} 条`);
  
  if (failCount > 0) {
    console.log('\n失败的规则:');
    results.filter(r => !r.success).forEach(r => {
      console.log(`  - ${r.keyword}`);
    });
  }
  
  console.log('\n=== 配置完成 ===');
  console.log('提示：如果创建失败，请确保：');
  console.log('1. 服务器正在运行 (npm run dev)');
  console.log('2. 使用正确的管理员凭据登录');
  console.log('3. 或者通过前端界面手动添加规则');
}

// 运行主函数
main().catch(error => {
  console.error('脚本执行出错:', error);
});