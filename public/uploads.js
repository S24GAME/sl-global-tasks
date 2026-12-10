/**
 * Upload page renderer for the classic-script frontend.
 * Publish the renderer explicitly on window for compatibility with the
 * navigation table in app.js and avoid relying on script-local scope.
 */
window.renderUploads = async function renderUploads() {
  const content = document.getElementById('content');
  if (!content) return;

  const escapeHtml = typeof window.esc === 'function'
    ? window.esc
    : value => String(value ?? '').replace(/[&<>"']/g, char => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
      }[char]));

  content.innerHTML = `
    <div class="page-title">Uploads</div>
    <div class="card">
      <div class="card-title">Upload files</div>
      <p class="muted small">Choose one or more files to upload. Supported file size limits are enforced by the server.</p>
      <form id="uploads-form">
        <div class="form-group">
          <label for="uploads-category">Category</label>
          <select id="uploads-category" class="form-control">
            <option value="general">General</option>
            <option value="proof">Task proof</option>
            <option value="profile">Profile</option>
          </select>
        </div>
        <div class="form-group">
          <label for="uploads-input">Files</label>
          <input id="uploads-input" class="form-control" type="file" multiple />
        </div>
        <div id="uploads-preview" class="muted small" aria-live="polite">No files selected</div>
        <button id="uploads-submit" class="btn btn-primary btn-block" type="submit" style="margin-top:0.75rem">Upload</button>
        <p id="uploads-message" class="muted small" role="status" aria-live="polite"></p>
      </form>
    </div>
    <div class="section-label left">YOUR FILES</div>
    <div id="uploads-list"><div class="empty-inline">Loading your files…</div></div>
  `;

  const input = document.getElementById('uploads-input');
  const preview = document.getElementById('uploads-preview');
  const form = document.getElementById('uploads-form');
  const submit = document.getElementById('uploads-submit');
  const message = document.getElementById('uploads-message');
  const list = document.getElementById('uploads-list');

  const renderFileList = files => {
    if (!list) return;
    if (!Array.isArray(files) || files.length === 0) {
      list.innerHTML = '<div class="empty-inline">No uploaded files yet</div>';
      return;
    }

    list.innerHTML = `<div class="task-list">${files.map(file => {
      const url = typeof file.url === 'string' &&
        (file.url.startsWith('/') || /^https:\/\//i.test(file.url)) ? file.url : '';
      const name = escapeHtml(file.originalName || file.name || 'Uploaded file');
      const fileType = escapeHtml(file.type || file.mimetype || 'file');
      const fileSize = typeof window.formatSize === 'function' ? window.formatSize(file.size) : '';
      const fileDate = typeof window.formatDate === 'function' ? window.formatDate(file.createdAt) : '';
      const previewMarkup = file.type === 'image' && url
        ? `<img src="${escapeHtml(url)}" alt="${name}" loading="lazy" style="max-width:100%;max-height:180px;border-radius:10px;margin-top:0.5rem" />`
        : '';
      return `<article class="task-card">
        <h3>${name}</h3>
        <p class="muted small">${fileType} · ${escapeHtml(fileSize)} · ${escapeHtml(fileDate)}</p>
        ${previewMarkup}
        ${url ? `<a class="btn btn-sm btn-outline-cyan" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;margin-top:0.5rem">Open file</a>` : ''}
      </article>`;
    }).join('')}</div>`;
  };

  const loadFiles = async () => {
    try {
      const headers = window.state?.token
        ? { Authorization: `Bearer ${window.state.token}` }
        : {};
      const response = await fetch('/api/upload/my', { headers });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || result.success === false) {
        throw new Error(result.message || `Unable to load uploads (${response.status})`);
      }
      renderFileList(result.data || []);
    } catch (error) {
      if (list) list.innerHTML = '<div class="empty-inline">Your files could not be loaded. You can still try uploading a file.</div>';
      if (message) message.textContent = error.message || 'Uploads are temporarily unavailable.';
    }
  };

  input?.addEventListener('change', () => {
    const files = Array.from(input.files || []);
    if (preview) {
      preview.textContent = files.length
        ? files.map(file => `${file.name} (${typeof window.formatSize === 'function' ? window.formatSize(file.size) : `${file.size} B`})`).join(', ')
        : 'No files selected';
    }
  });

  form?.addEventListener('submit', async event => {
    event.preventDefault();
    const files = Array.from(input?.files || []);
    if (!files.length) {
      if (message) message.textContent = 'Select at least one file to upload.';
      return;
    }

    if (submit) submit.disabled = true;
    if (message) message.textContent = 'Uploading…';
    try {
      const formData = new FormData();
      const multiple = files.length > 1;
      files.forEach(file => formData.append(multiple ? 'files' : 'file', file));
      formData.append('category', document.getElementById('uploads-category')?.value || 'general');
      const headers = window.state?.token
        ? { Authorization: `Bearer ${window.state.token}` }
        : {};
      const response = await fetch(`/api/upload${multiple ? '/multiple' : ''}`, {
        method: 'POST',
        headers,
        body: formData
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || result.success === false) {
        throw new Error(result.message || `Upload failed (${response.status})`);
      }

      if (message) message.textContent = 'Upload complete.';
      form.reset();
      if (preview) preview.textContent = 'No files selected';
      await loadFiles();
      if (typeof window.toast === 'function') window.toast('Upload complete', 'success');
    } catch (error) {
      if (message) message.textContent = error.message || 'Upload failed. Please try again.';
      if (typeof window.toast === 'function') window.toast(error.message || 'Upload failed', 'error');
    } finally {
      if (submit) submit.disabled = false;
    }
  });

  await loadFiles();
};
