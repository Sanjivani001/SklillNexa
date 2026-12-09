document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('resume-upload-form');
  const fileInput = document.getElementById('resume-file');
  const selection = document.getElementById('resume-selection');
  const button = document.getElementById('resume-upload-button');
  const status = document.getElementById('resume-upload-status');
  const maxBytes = 5 * 1024 * 1024;

  if (form && fileInput && selection && button && status) {
    fileInput.addEventListener('change', () => {
      const file = fileInput.files && fileInput.files[0];
      if (!file) {
        selection.textContent = '';
        return;
      }

      const size = file.size < 1024 * 1024
        ? `${(file.size / 1024).toFixed(1)} KB`
        : `${(file.size / (1024 * 1024)).toFixed(2)} MB`;
      selection.textContent = `${file.name} · ${size}`;
    });

    form.addEventListener('submit', (event) => {
      const file = fileInput.files && fileInput.files[0];
      if (!file || file.size > maxBytes) {
        return;
      }

      event.preventDefault();
      button.disabled = true;
      button.textContent = 'Uploading…';
      status.classList.remove('hidden');
      form.submit();
    });
  }
});
