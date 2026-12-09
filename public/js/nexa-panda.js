document.addEventListener('DOMContentLoaded', () => {
  const widget = document.getElementById('nexa-panda-widget');
  if (!widget) return;

  const toggle = document.getElementById('nexa-panda-toggle');
  const panel = document.getElementById('nexa-panda-panel');
  const close = document.getElementById('nexa-panda-close');
  const character = widget.querySelector('[data-panda-character]');
  const messages = document.getElementById('nexa-panda-messages');
  const form = document.getElementById('nexa-panda-chat-form');
  const input = document.getElementById('nexa-panda-input');
  const reminder = document.getElementById('nexa-panda-reminder');
  const settingsForm = document.querySelector('.nexa-panda-settings');
  const settingsStatus = document.getElementById('nexa-panda-settings-status');
  let settings = { muteSound: true };
  let pendingChime = false;
  let grumpyTimer;

  const addMessage = (text, sender) => {
    const message = document.createElement('p');
    message.className = `nexa-panda-message ${sender === 'user' ? 'nexa-panda-message-user' : 'nexa-panda-message-bot'}`;
    message.textContent = text;
    messages.appendChild(message);
    messages.scrollTop = messages.scrollHeight;
    return message;
  };

  const setMood = (mood) => {
    character.dataset.mood = mood;
    window.clearTimeout(grumpyTimer);
    if (mood === 'grumpy') {
      grumpyTimer = window.setTimeout(setLocalTimeMood, 12000);
    }
  };

  function setLocalTimeMood() {
    const hour = new Date().getHours();
    setMood(hour >= 22 || hour < 6 ? 'sleepy' : 'happy');
  }

  const applySettings = (nextSettings) => {
    settings = { ...settings, ...nextSettings };
    widget.classList.toggle('is-reduced-motion', settings.reducedMotion);
    widget.classList.toggle('is-paused', settings.pauseAnimations);
    settingsForm.querySelectorAll('input[type="checkbox"]').forEach((checkbox) => {
      checkbox.checked = Boolean(settings[checkbox.name]);
    });
  };

  const playChime = () => {
    if (settings.muteSound || !window.AudioContext) return;
    const audio = new AudioContext();
    if (audio.state !== 'running') {
      audio.close();
      return;
    }
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = 660;
    gain.gain.setValueAtTime(0.08, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.22);
    oscillator.connect(gain);
    gain.connect(audio.destination);
    oscillator.start();
    oscillator.stop(audio.currentTime + 0.22);
    oscillator.onended = () => audio.close();
  };

  const celebrate = (text) => {
    const toast = document.getElementById('nexa-panda-toast');
    toast.textContent = text;
    setMood('excited');
    pendingChime = true;
    window.setTimeout(() => { toast.textContent = ''; setLocalTimeMood(); }, 5000);
  };

  const fetchSummary = async () => {
    try {
      const response = await fetch('/api/companion', { headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error('NexaPanda could not load your companion data.');
      const summary = await response.json();
      applySettings(summary.settings || {});
      document.getElementById('nexa-panda-level').textContent = summary.level.name;
      document.getElementById('nexa-panda-xp').textContent = `${summary.xp} XP`;
      document.getElementById('nexa-panda-energy').textContent = `${summary.energy}/100 energy`;
      document.getElementById('nexa-panda-streak').textContent = `${summary.streak} day streak`;
      if (summary.reminder) {
        reminder.textContent = summary.reminder;
        reminder.hidden = false;
      }
      setLocalTimeMood();
    } catch (error) {
      document.getElementById('nexa-panda-xp').textContent = 'Try again later';
    }
  };

  const openPanel = () => {
    panel.hidden = false;
    toggle.setAttribute('aria-expanded', 'true');
    input.focus();
    if (pendingChime) { playChime(); pendingChime = false; }
  };
  const closePanel = () => {
    panel.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
    toggle.focus();
  };
  toggle.addEventListener('click', () => (panel.hidden ? openPanel() : closePanel()));
  close.addEventListener('click', closePanel);

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    addMessage(text, 'user');
    input.value = '';
    const waiting = addMessage('Checking your saved SkillNexa data…', 'bot');
    form.querySelector('button').disabled = true;
    try {
      const response = await fetch('/api/companion/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ message: text })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'I could not answer right now. Please try again.');
      waiting.textContent = result.text;
      setMood(result.mood || 'happy');
    } catch (error) {
      waiting.textContent = error.message || 'I could not reach your saved data. Please try again.';
    } finally {
      form.querySelector('button').disabled = false;
      input.focus();
    }
  });

  document.querySelectorAll('[data-panda-prompt]').forEach((button) => {
    button.addEventListener('click', () => {
      input.value = button.dataset.pandaPrompt;
      form.requestSubmit();
    });
  });

  settingsForm.addEventListener('change', async (event) => {
    const checkbox = event.target;
    if (!checkbox.matches('input[type="checkbox"]')) return;
    checkbox.disabled = true;
    settingsStatus.textContent = 'Saving…';
    try {
      const response = await fetch('/api/companion/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ [checkbox.name]: checkbox.checked })
      });
      const saved = await response.json();
      if (!response.ok) throw new Error(saved.error || 'Could not save this setting.');
      applySettings(saved);
      settingsStatus.textContent = 'Settings saved.';
    } catch (error) {
      checkbox.checked = !checkbox.checked;
      settingsStatus.textContent = error.message || 'Could not save this setting.';
    } finally {
      checkbox.disabled = false;
    }
  });

  const params = new URLSearchParams(window.location.search);
  if (params.get('celebration') === 'assessment') celebrate('Assessment complete! Your saved XP and result are ready.');
  if (params.get('celebration') === 'task') celebrate('Roadmap step complete! Thanks for making progress.');
  fetchSummary();
});
