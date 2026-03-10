// Auth page logic moved to external file to comply with CSP (no inline scripts).

// Elements
const loginForm = document.getElementById('login-form');
const registerForm = document.getElementById('register-form');
const userInfo = document.getElementById('user-info');
const message = document.getElementById('message');

// Toggle forms
document.getElementById('show-register').addEventListener('click', function (e) {
  e.preventDefault();
  loginForm.style.display = 'none';
  registerForm.style.display = 'block';
  userInfo.style.display = 'none';
});

document.getElementById('show-login').addEventListener('click', function (e) {
  e.preventDefault();
  registerForm.style.display = 'none';
  loginForm.style.display = 'block';
  userInfo.style.display = 'none';
});

function showMessage(text, type) {
  message.textContent = text;
  message.className = `message ${type}`;
  message.style.display = 'block';
  setTimeout(() => {
    message.style.display = 'none';
  }, 3000);
}

function getApiBase() {
  if (window.API_BASE) return window.API_BASE;
  if (window.APP_CONFIG && window.APP_CONFIG.API_BASE) return window.APP_CONFIG.API_BASE;
  return window.location.origin || 'http://localhost:4000';
}

// Register
document.getElementById('register-btn').addEventListener('click', async function () {
  const username = document.getElementById('register-username').value;
  const password = document.getElementById('register-password').value;

  if (!username || !password) {
    showMessage('请填写所有字段', 'error');
    return;
  }

  try {
    const response = await fetch(`${getApiBase()}/api/v1/auth/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ username, password }),
    });

    const data = await response.json();

    if (response.ok) {
      showMessage('注册成功，请登录', 'success');
      registerForm.style.display = 'none';
      loginForm.style.display = 'block';
    } else {
      showMessage(data.message || '注册失败', 'error');
    }
  } catch (error) {
    showMessage('服务器错误', 'error');
    console.error(error);
  }
});

// Login
document.getElementById('login-btn').addEventListener('click', async function () {
  const username = document.getElementById('login-username').value;
  const password = document.getElementById('login-password').value;

  if (!username || !password) {
    showMessage('请填写所有字段', 'error');
    return;
  }

  try {
    const response = await fetch(`${getApiBase()}/api/v1/auth/login`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ username, password }),
    });

    let data;
    try {
      data = await response.json();
    } catch (_err) {
      data = { message: '服务器响应格式错误' };
    }

    if (response.ok) {
      if (data && data.user) {
        localStorage.setItem('user', JSON.stringify(data.user));
        if (data.access_token) {
          localStorage.setItem('access_token', data.access_token);
        }
        window.location.href = '/chat.html';
      } else {
        showMessage('登录失败: 响应数据格式错误', 'error');
      }
    } else {
      showMessage(data.message || `登录失败: ${response.status} ${response.statusText}`, 'error');
    }
  } catch (error) {
    showMessage('服务器错误: ' + error.message, 'error');
    console.error('登录请求错误:', error);
  }
});

// Logout
document.getElementById('logout-btn').addEventListener('click', async function () {
  try {
    await fetch(`${getApiBase()}/api/v1/auth/logout`, {
      method: 'POST',
      credentials: 'include',
    });
  } catch (error) {
    console.error('退出登录请求失败:', error);
  }

  localStorage.removeItem('user');
  localStorage.removeItem('access_token');
  userInfo.style.display = 'none';
  loginForm.style.display = 'block';
  showMessage('已退出登录', 'success');
});

function showUserInfo(user) {
  loginForm.style.display = 'none';
  registerForm.style.display = 'none';
  userInfo.style.display = 'block';

  document.getElementById('user-details').innerHTML = `
    <p><strong>用户名:</strong> ${user.username}</p>
    <p><strong>用户ID:</strong> ${user.id}</p>
    <p><strong>管理员:</strong> ${user.isAdmin ? '是' : '否'}</p>
  `;
}

let loginPasswordTimeout;
let registerPasswordTimeout;

// Login password toggle
document.getElementById('toggle-login-password').addEventListener('click', function () {
  const passwordInput = document.getElementById('login-password');
  const toggleButton = this;

  if (passwordInput.type === 'password') {
    passwordInput.type = 'text';
    toggleButton.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M8 1C4.13401 1 1 4.13401 1 8C1 11.866 4.13401 15 8 15C11.866 15 15 11.866 15 8C15 4.13401 11.866 1 8 1ZM8 13C5.23858 13 3 10.7614 3 8C3 5.23858 5.23858 3 8 3C10.7614 3 13 5.23858 13 8C13 10.7614 10.7614 13 8 13ZM8 5C9.65685 5 11 6.34315 11 8C11 9.65685 9.65685 11 8 11C6.34315 11 5 9.65685 5 8C5 6.34315 6.34315 5 8 5Z" stroke="currentColor" stroke-width="1.5" fill="none"/>
        <path d="M3 3L13 13" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
      </svg>
    `;

    clearTimeout(loginPasswordTimeout);
    loginPasswordTimeout = setTimeout(() => {
      passwordInput.type = 'password';
      toggleButton.innerHTML = `
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M8 1C4.13401 1 1 4.13401 1 8C1 11.866 4.13401 15 8 15C11.866 15 15 11.866 15 8C15 4.13401 11.866 1 8 1ZM8 13C5.23858 13 3 10.7614 3 8C3 5.23858 5.23858 3 8 3C10.7614 3 13 5.23858 13 8C13 10.7614 10.7614 13 8 13ZM8 5C9.65685 5 11 6.34315 11 8C11 9.65685 9.65685 11 8 11C6.34315 11 5 9.65685 5 8C5 6.34315 6.34315 5 8 5Z" stroke="currentColor" stroke-width="1.5" fill="none"/>
        </svg>
      `;
    }, 10000);
  } else {
    passwordInput.type = 'password';
    toggleButton.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M8 1C4.13401 1 1 4.13401 1 8C1 11.866 4.13401 15 8 15C11.866 15 15 11.866 15 8C15 4.13401 11.866 1 8 1ZM8 13C5.23858 13 3 10.7614 3 8C3 5.23858 5.23858 3 8 3C10.7614 3 13 5.23858 13 8C13 10.7614 10.7614 13 8 13ZM8 5C9.65685 5 11 6.34315 11 8C11 9.65685 9.65685 11 8 11C6.34315 11 5 9.65685 5 8C5 6.34315 6.34315 5 8 5Z" stroke="currentColor" stroke-width="1.5" fill="none"/>
      </svg>
    `;
    clearTimeout(loginPasswordTimeout);
  }
});

// Register password toggle
document.getElementById('toggle-register-password').addEventListener('click', function () {
  const passwordInput = document.getElementById('register-password');
  const toggleButton = this;

  if (passwordInput.type === 'password') {
    passwordInput.type = 'text';
    toggleButton.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M8 1C4.13401 1 1 4.13401 1 8C1 11.866 4.13401 15 8 15C11.866 15 15 11.866 15 8C15 4.13401 11.866 1 8 1ZM8 13C5.23858 13 3 10.7614 3 8C3 5.23858 5.23858 3 8 3C10.7614 3 13 5.23858 13 8C13 10.7614 10.7614 13 8 13ZM8 5C9.65685 5 11 6.34315 11 8C11 9.65685 9.65685 11 8 11C6.34315 11 5 9.65685 5 8C5 6.34315 6.34315 5 8 5Z" stroke="currentColor" stroke-width="1.5" fill="none"/>
        <path d="M3 3L13 13" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
      </svg>
    `;

    clearTimeout(registerPasswordTimeout);
    registerPasswordTimeout = setTimeout(() => {
      passwordInput.type = 'password';
      toggleButton.innerHTML = `
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M8 1C4.13401 1 1 4.13401 1 8C1 11.866 4.13401 15 8 15C11.866 15 15 11.866 15 8C15 4.13401 11.866 1 8 1ZM8 13C5.23858 13 3 10.7614 3 8C3 5.23858 5.23858 3 8 3C10.7614 3 13 5.23858 13 8C13 10.7614 10.7614 13 8 13ZM8 5C9.65685 5 11 6.34315 11 8C11 9.65685 9.65685 11 8 11C6.34315 11 5 9.65685 5 8C5 6.34315 6.34315 5 8 5Z" stroke="currentColor" stroke-width="1.5" fill="none"/>
        </svg>
      `;
    }, 10000);
  } else {
    passwordInput.type = 'password';
    toggleButton.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M8 1C4.13401 1 1 4.13401 1 8C1 11.866 4.13401 15 8 15C11.866 15 15 11.866 15 8C15 4.13401 11.866 1 8 1ZM8 13C5.23858 13 3 10.7614 3 8C3 5.23858 5.23858 3 8 3C10.7614 3 13 5.23858 13 8C13 10.7614 10.7614 13 8 13ZM8 5C9.65685 5 11 6.34315 11 8C11 9.65685 9.65685 11 8 11C6.34315 11 5 9.65685 5 8C5 6.34315 6.34315 5 8 5Z" stroke="currentColor" stroke-width="1.5" fill="none"/>
      </svg>
    `;
    clearTimeout(registerPasswordTimeout);
  }
});

window.onload = function () {
  const user = localStorage.getItem('user');
  if (user) {
    showUserInfo(JSON.parse(user));
  }
};
