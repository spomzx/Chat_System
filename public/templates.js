(() => {
  const API = {
    templates: '/message/templates',
    template: (id) => `/message/templates/${encodeURIComponent(id)}`,
    render: (id) => `/message/templates/${encodeURIComponent(id)}/render`,
  };

  const $ = (id) => document.getElementById(id);

  const els = {
    templateList: $('templateList'),
    templateCount: $('templateCount'),
    btnCreateTemplate: $('btnCreateTemplate'),
    templateModal: $('templateModal'),
    templateForm: $('templateForm'),
    templateId: $('templateId'),
    templateName: $('templateName'),
    templateChannel: $('templateChannel'),
    templateContent: $('templateContent'),
    modalTitle: $('modalTitle'),
    renderPreview: $('renderPreview'),
    renderedContent: $('renderedContent'),
  };

  async function httpJson(url, options = {}) {
    const resp = await fetch(url, {
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options,
    });
    if (!resp.ok) {
      const text = await resp.text().catch(() => '');
      throw new Error(`${resp.status} ${resp.statusText} ${text}`);
    }
    const ct = resp.headers.get('content-type') || '';
    if (ct.includes('application/json')) return resp.json();
    return resp.text();
  }

  function escapeHtml(s) {
    return String(s ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#039;');
  }

  async function loadTemplates() {
    try {
      const templates = await httpJson(API.templates);
      renderTemplates(templates);
      els.templateCount.textContent = templates.length;
    } catch (error) {
      console.error('加载快捷回复失败:', error);
      alert('加载快捷回复失败: ' + (error.message || '未知错误'));
    }
  }

  function renderTemplates(templates) {
    if (!els.templateList) return;

    els.templateList.innerHTML = templates
      .map((template) => {
        return `
          <div class="template-card">
            <div class="template-header">
              <div class="template-name">${escapeHtml(template.name)}</div>
              <div class="template-actions">
                <button class="btn" onclick="editTemplate('${template.id}')">编辑</button>
                <button class="btn" onclick="deleteTemplate('${template.id}')">删除</button>
              </div>
            </div>
            <div class="template-content">${escapeHtml(template.content)}</div>
          </div>
        `;
      })
      .join('');
  }

  function openModal(title, template = null) {
    els.modalTitle.textContent = title;
    els.templateId.value = template?.id || '';
    els.templateName.value = template?.name || '';
    els.templateContent.value = template?.content || '';
    els.renderPreview.style.display = 'none';
    els.templateModal.style.display = 'flex';
  }

  function closeModal() {
    els.templateModal.style.display = 'none';
  }

  async function saveTemplate(e) {
    e.preventDefault();
    
    const id = els.templateId.value;
    const name = els.templateName.value.trim();
    const content = els.templateContent.value.trim();

    if (!name || !content) {
      alert('请填写关键字和回复内容');
      return;
    }

    try {
      if (id) {
        // 更新快捷回复
        await httpJson(API.template(id), {
          method: 'PUT',
          body: JSON.stringify({ name, content })
        });
        alert('快捷回复更新成功');
      } else {
        // 创建快捷回复
        await httpJson(API.templates, {
          method: 'POST',
          body: JSON.stringify({ name, content })
        });
        alert('快捷回复创建成功');
      }
      closeModal();
      loadTemplates();
    } catch (error) {
      console.error('保存快捷回复失败:', error);
      alert('保存快捷回复失败: ' + (error.message || '未知错误'));
    }
  }

  async function editTemplate(id) {
    try {
      const template = await httpJson(API.template(id));
      openModal('编辑快捷回复', template);
    } catch (error) {
      console.error('获取快捷回复失败:', error);
      alert('获取快捷回复失败: ' + (error.message || '未知错误'));
    }
  }

  async function deleteTemplate(id) {
    if (!confirm('确定要删除这个快捷回复吗？')) return;

    try {
      await httpJson(API.template(id), { method: 'DELETE' });
      alert('快捷回复删除成功');
      loadTemplates();
    } catch (error) {
      console.error('删除快捷回复失败:', error);
      alert('删除快捷回复失败: ' + (error.message || '未知错误'));
    }
  }

  async function previewTemplate() {
    const content = els.templateContent.value;

    if (!content) {
      els.renderPreview.style.display = 'none';
      return;
    }

    // 从模板内容中提取变量
    const variables = new Set();
    const regex = /\{\{([^}]+)\}\}/g;
    let match;
    while ((match = regex.exec(content)) !== null) {
      variables.add(match[1].trim());
    }

    // 生成预览变量
    const previewVariables = {};
    variables.forEach(variable => {
      previewVariables[variable] = `[${variable}]`;
    });

    // 简单渲染预览
    let rendered = content;
    variables.forEach(variable => {
      const regex = new RegExp(`\{\{${variable}\}\}`);
      rendered = rendered.replace(regex, previewVariables[variable]);
    });

    els.renderedContent.textContent = rendered;
    els.renderPreview.style.display = 'block';
  }

  function bindUi() {
    els.btnCreateTemplate?.addEventListener('click', () => openModal('创建模板'));
    els.templateForm?.addEventListener('submit', saveTemplate);
    els.templateContent?.addEventListener('input', previewTemplate);
  }

  async function init() {
    bindUi();
    await loadTemplates();
  }

  window.editTemplate = editTemplate;
  window.deleteTemplate = deleteTemplate;
  window.closeModal = closeModal;

  init().catch((e) => console.warn('初始化失败', e));
})();