(function () {
  'use strict';

  // --- State ---
  let currentRoleplay = null;
  let prepTimerInterval = null;
  let presentTimerInterval = null;
  let prepSecondsLeft = 600;
  let presentSecondsLeft = 600;
  let piData = null;

  // --- DOM Elements ---
  const apiKeySection = document.getElementById('api-key-section');
  const apiKeyInput = document.getElementById('api-key-input');
  const saveApiKeyBtn = document.getElementById('save-api-key');
  const skipApiKeyBtn = document.getElementById('skip-api-key');
  const generateSection = document.getElementById('generate-section');
  const generateBtn = document.getElementById('generate-btn');
  const generateLoading = document.getElementById('generate-loading');
  const instructionalAreaSelect = document.getElementById('instructional-area-select');
  const prepSection = document.getElementById('prep-section');
  const prepTimer = document.getElementById('prep-timer');
  const prepProgressBar = document.getElementById('prep-progress-bar');
  const instructionalAreaDisplay = document.getElementById('instructional-area-display');
  const piList = document.getElementById('performance-indicators-list');
  const eventSituation = document.getElementById('event-situation');
  const eventNumber = document.getElementById('event-number');
  const prepNotes = document.getElementById('prep-notes');
  const startPresentationBtn = document.getElementById('start-presentation-btn');
  const presentSection = document.getElementById('present-section');
  const presentTimer = document.getElementById('present-timer');
  const presentProgressBar = document.getElementById('present-progress-bar');
  const presentPiList = document.getElementById('present-pi-list');
  const presentNotesDisplay = document.getElementById('present-notes-display');
  const presentationResponse = document.getElementById('presentation-response');
  const submitPresentationBtn = document.getElementById('submit-presentation-btn');
  const resultsSection = document.getElementById('results-section');
  const resultsLoading = document.getElementById('results-loading');
  const resultsContent = document.getElementById('results-content');
  const newRoleplayBtn = document.getElementById('new-roleplay-btn');

  // --- Init ---
  async function init() {
    // Load PI data for the dropdown
    try {
      const res = await fetch('/api/performance-indicators');
      piData = await res.json();
      populateInstructionalAreas();
    } catch (e) {
      console.error('Failed to load PI data:', e);
    }

    // Check for saved API key or server key
    const savedKey = localStorage.getItem('anthropic_api_key');
    if (savedKey) {
      showSection('generate');
    }
    // Check if server has a key
    try {
      const res = await fetch('/api/check-key');
      const data = await res.json();
      if (data.hasKey) {
        showSection('generate');
      }
    } catch (e) {
      // ignore
    }

    setupEventListeners();
  }

  function populateInstructionalAreas() {
    if (!piData) return;
    const allAreas = [];
    for (const tier of Object.values(piData.tiers)) {
      for (const [key, area] of Object.entries(tier.instructionalAreas)) {
        if (area.performanceIndicators.length >= 4) {
          allAreas.push({ key, name: area.name, tier: tier.name });
        }
      }
    }
    allAreas.forEach(area => {
      const opt = document.createElement('option');
      opt.value = area.key;
      opt.textContent = `${area.name} (${area.tier})`;
      instructionalAreaSelect.appendChild(opt);
    });
  }

  function setupEventListeners() {
    saveApiKeyBtn.addEventListener('click', () => {
      const key = apiKeyInput.value.trim();
      if (key) {
        localStorage.setItem('anthropic_api_key', key);
        showSection('generate');
      }
    });

    skipApiKeyBtn.addEventListener('click', () => {
      showSection('generate');
    });

    generateBtn.addEventListener('click', generateRoleplay);
    startPresentationBtn.addEventListener('click', startPresentation);
    submitPresentationBtn.addEventListener('click', submitPresentation);
    newRoleplayBtn.addEventListener('click', () => {
      currentRoleplay = null;
      prepSecondsLeft = 600;
      presentSecondsLeft = 600;
      showSection('generate');
    });
  }

  function showSection(name) {
    apiKeySection.classList.add('hidden');
    generateSection.classList.add('hidden');
    prepSection.classList.add('hidden');
    presentSection.classList.add('hidden');
    resultsSection.classList.add('hidden');

    switch (name) {
      case 'apikey': apiKeySection.classList.remove('hidden'); break;
      case 'generate': generateSection.classList.remove('hidden'); break;
      case 'prep': prepSection.classList.remove('hidden'); break;
      case 'present': presentSection.classList.remove('hidden'); break;
      case 'results': resultsSection.classList.remove('hidden'); break;
    }
    window.scrollTo(0, 0);
  }

  function getApiKey() {
    return localStorage.getItem('anthropic_api_key') || '';
  }

  // --- Generate Roleplay ---
  async function generateRoleplay() {
    generateBtn.classList.add('hidden');
    generateLoading.classList.remove('hidden');

    const area = instructionalAreaSelect.value;

    try {
      const res = await fetch('/api/generate-roleplay', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-API-Key': getApiKey()
        },
        body: JSON.stringify({ instructionalArea: area === 'random' ? null : area })
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to generate roleplay');
      }

      currentRoleplay = await res.json();
      displayRoleplay();
      showSection('prep');
      startPrepTimer();
    } catch (e) {
      alert('Error generating roleplay: ' + e.message);
    } finally {
      generateBtn.classList.remove('hidden');
      generateLoading.classList.add('hidden');
    }
  }

  function displayRoleplay() {
    const rp = currentRoleplay;
    instructionalAreaDisplay.textContent = rp.instructionalArea;
    eventNumber.textContent = rp.eventCode || 'PFI';

    piList.innerHTML = '';
    rp.performanceIndicators.forEach(pi => {
      const li = document.createElement('li');
      li.textContent = pi;
      piList.appendChild(li);
    });

    eventSituation.textContent = rp.situation;
  }

  // --- Prep Timer ---
  function startPrepTimer() {
    prepSecondsLeft = 600;
    updateTimerDisplay(prepTimer, prepSecondsLeft);
    updateProgressBar(prepProgressBar, prepSecondsLeft, 600);

    prepTimerInterval = setInterval(() => {
      prepSecondsLeft--;
      updateTimerDisplay(prepTimer, prepSecondsLeft);
      updateProgressBar(prepProgressBar, prepSecondsLeft, 600);

      const timerBar = prepTimer.closest('.timer-bar');
      if (prepSecondsLeft <= 60) {
        timerBar.classList.add('timer-critical');
        timerBar.classList.remove('timer-warning');
      } else if (prepSecondsLeft <= 120) {
        timerBar.classList.add('timer-warning');
      }

      if (prepSecondsLeft <= 0) {
        clearInterval(prepTimerInterval);
        startPresentation();
      }
    }, 1000);
  }

  // --- Presentation ---
  function startPresentation() {
    clearInterval(prepTimerInterval);

    // Copy PI list and notes to presentation view
    presentPiList.innerHTML = '';
    currentRoleplay.performanceIndicators.forEach(pi => {
      const li = document.createElement('li');
      li.textContent = pi;
      presentPiList.appendChild(li);
    });
    presentNotesDisplay.textContent = prepNotes.value || '(no notes taken)';
    presentationResponse.value = '';

    showSection('present');
    startPresentTimer();
    presentationResponse.focus();
  }

  function startPresentTimer() {
    presentSecondsLeft = 600;
    updateTimerDisplay(presentTimer, presentSecondsLeft);
    updateProgressBar(presentProgressBar, presentSecondsLeft, 600);

    presentTimerInterval = setInterval(() => {
      presentSecondsLeft--;
      updateTimerDisplay(presentTimer, presentSecondsLeft);
      updateProgressBar(presentProgressBar, presentSecondsLeft, 600);

      const timerBar = presentTimer.closest('.timer-bar');
      if (presentSecondsLeft <= 60) {
        timerBar.classList.add('timer-critical');
        timerBar.classList.remove('timer-warning');
      } else if (presentSecondsLeft <= 120) {
        timerBar.classList.add('timer-warning');
      }

      if (presentSecondsLeft <= 0) {
        clearInterval(presentTimerInterval);
        submitPresentation();
      }
    }, 1000);
  }

  // --- Submit Presentation ---
  async function submitPresentation() {
    clearInterval(presentTimerInterval);

    const response = presentationResponse.value.trim();
    if (!response) {
      if (!confirm('You haven\'t typed a response yet. Submit empty response?')) {
        return;
      }
    }

    showSection('results');
    resultsLoading.classList.remove('hidden');
    resultsContent.classList.add('hidden');

    try {
      const res = await fetch('/api/grade-presentation', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-API-Key': getApiKey()
        },
        body: JSON.stringify({
          roleplay: currentRoleplay,
          response: response,
          timeUsed: 600 - presentSecondsLeft
        })
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to grade presentation');
      }

      const results = await res.json();
      displayResults(results);
    } catch (e) {
      alert('Error grading presentation: ' + e.message);
      showSection('present');
    }
  }

  function displayResults(results) {
    resultsLoading.classList.add('hidden');
    resultsContent.classList.remove('hidden');

    // Overall score
    document.getElementById('overall-score-value').textContent = results.overallScore;

    // Score breakdown
    document.getElementById('pi-score').textContent = `${results.piScore}/50`;
    document.getElementById('skills-score').textContent = `${results.skillsScore}/30`;
    document.getElementById('presentation-score').textContent = `${results.presentationScore}/20`;

    document.getElementById('pi-score-bar').style.width = `${(results.piScore / 50) * 100}%`;
    document.getElementById('skills-score-bar').style.width = `${(results.skillsScore / 30) * 100}%`;
    document.getElementById('presentation-score-bar').style.width = `${(results.presentationScore / 20) * 100}%`;

    // Detailed feedback
    document.getElementById('detailed-feedback').textContent = results.overallFeedback;

    // PI feedback
    const piFeedback = document.getElementById('pi-feedback');
    piFeedback.innerHTML = '';
    if (results.piBreakdown && results.piBreakdown.length > 0) {
      results.piBreakdown.forEach(pi => {
        const div = document.createElement('div');
        div.className = 'pi-feedback-item';
        div.innerHTML = `
          <h4>${escapeHtml(pi.indicator)}</h4>
          <span class="pi-feedback-score">${pi.score}/12</span>
          <p>${escapeHtml(pi.feedback)}</p>
        `;
        piFeedback.appendChild(div);
      });
    }

    // Improvement suggestions
    document.getElementById('improvement-suggestions').textContent = results.improvements;
  }

  // --- Utility ---
  function updateTimerDisplay(element, seconds) {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    element.textContent = `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  }

  function updateProgressBar(bar, remaining, total) {
    bar.style.width = `${(remaining / total) * 100}%`;
  }

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  // --- Start ---
  init();
})();
