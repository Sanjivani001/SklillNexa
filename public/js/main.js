document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('.toggle-password').forEach((button) => {
    button.addEventListener('click', () => {
      const targetId = button.getAttribute('data-target');
      const input = document.getElementById(targetId);

      if (!input) {
        return;
      }

      const isPassword = input.type === 'password';
      input.type = isPassword ? 'text' : 'password';
      button.textContent = isPassword ? 'Hide' : 'Show';
    });
  });

  document.querySelectorAll('[data-add-row]').forEach((button) => {
    button.addEventListener('click', () => {
      const template = document.getElementById(button.dataset.addRow);
      const target = document.getElementById(button.dataset.target);

      if (!template || !target) {
        return;
      }

      target.appendChild(template.content.cloneNode(true));
    });
  });

  document.addEventListener('click', (event) => {
    const removeButton = event.target.closest('[data-remove-row]');

    if (removeButton) {
      removeButton.closest('[data-repeat-row]').remove();
    }
  });

  console.log('SkillNexa frontend loaded successfully.');
});
