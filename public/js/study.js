(function () {
  'use strict';

  // --- State ---
  let piData = null;
  let allPIs = [];
  let filteredPIs = [];
  let flashcardIndex = 0;
  let flashcardDeck = [];
  let quizQuestions = [];
  let quizIndex = 0;
  let quizCorrect = 0;
  let quizResults = [];

  // --- DOM ---
  const tierFilter = document.getElementById('tier-filter');
  const areaFilter = document.getElementById('area-filter');
  const levelFilter = document.getElementById('level-filter');
  const tabBtns = document.querySelectorAll('.tab-btn');
  const browseTab = document.getElementById('browse-tab');
  const flashcardsTab = document.getElementById('flashcards-tab');
  const quizTab = document.getElementById('quiz-tab');
  const piListContainer = document.getElementById('pi-list-container');

  // Flashcard
  const flashcard = document.getElementById('flashcard');
  const flashcardFrontText = document.getElementById('flashcard-front-text');
  const flashcardBackText = document.getElementById('flashcard-back-text');
  const flashcardAreaTag = document.getElementById('flashcard-area-tag');
  const flashcardCounter = document.getElementById('flashcard-counter');
  const prevCardBtn = document.getElementById('prev-card-btn');
  const nextCardBtn = document.getElementById('next-card-btn');
  const shuffleBtn = document.getElementById('shuffle-btn');

  // Quiz
  const startQuizBtn = document.getElementById('start-quiz-btn');
  const quizSetup = document.getElementById('quiz-setup');
  const quizActive = document.getElementById('quiz-active');
  const quizResultsDiv = document.getElementById('quiz-results');

  // --- Init ---
  async function init() {
    try {
      const res = await fetch('/api/performance-indicators');
      piData = await res.json();
      buildAllPIs();
      populateAreaFilter();
      renderBrowse();
      setupFlashcards();
    } catch (e) {
      console.error('Failed to load PI data:', e);
      piListContainer.innerHTML = '<p>Failed to load performance indicators data.</p>';
    }

    setupEventListeners();
  }

  function buildAllPIs() {
    allPIs = [];
    for (const [tierKey, tier] of Object.entries(piData.tiers)) {
      for (const [areaKey, area] of Object.entries(tier.instructionalAreas)) {
        area.performanceIndicators.forEach(pi => {
          allPIs.push({
            ...pi,
            areaKey,
            areaName: area.name,
            areaCode: area.code,
            tierKey,
            tierName: tier.name
          });
        });
      }
    }
    filteredPIs = [...allPIs];
  }

  function populateAreaFilter() {
    areaFilter.innerHTML = '<option value="all">All Areas</option>';
    const areas = new Map();
    for (const tier of Object.values(piData.tiers)) {
      for (const [key, area] of Object.entries(tier.instructionalAreas)) {
        if (!areas.has(key)) {
          areas.set(key, area.name);
        }
      }
    }
    for (const [key, name] of areas) {
      const opt = document.createElement('option');
      opt.value = key;
      opt.textContent = name;
      areaFilter.appendChild(opt);
    }
  }

  function setupEventListeners() {
    // Tabs
    tabBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        tabBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const tab = btn.dataset.tab;
        browseTab.classList.toggle('hidden', tab !== 'browse');
        flashcardsTab.classList.toggle('hidden', tab !== 'flashcards');
        quizTab.classList.toggle('hidden', tab !== 'quiz');
        if (tab === 'flashcards') setupFlashcards();
      });
    });

    // Filters
    tierFilter.addEventListener('change', applyFilters);
    areaFilter.addEventListener('change', applyFilters);
    levelFilter.addEventListener('change', applyFilters);

    // Flashcard
    flashcard.addEventListener('click', () => flashcard.classList.toggle('flipped'));
    flashcard.addEventListener('keydown', e => {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        flashcard.classList.toggle('flipped');
      }
    });
    prevCardBtn.addEventListener('click', () => navigateFlashcard(-1));
    nextCardBtn.addEventListener('click', () => navigateFlashcard(1));
    shuffleBtn.addEventListener('click', () => {
      shuffleArray(flashcardDeck);
      flashcardIndex = 0;
      showFlashcard();
    });
    document.querySelectorAll('.rate-btn').forEach(btn => {
      btn.addEventListener('click', () => navigateFlashcard(1));
    });

    // Quiz
    startQuizBtn.addEventListener('click', startQuiz);
    document.getElementById('quiz-next-btn').addEventListener('click', nextQuizQuestion);
    document.getElementById('restart-quiz-btn').addEventListener('click', () => {
      quizSetup.classList.remove('hidden');
      quizActive.classList.add('hidden');
      quizResultsDiv.classList.add('hidden');
    });
  }

  function applyFilters() {
    const tierVal = tierFilter.value;
    const areaVal = areaFilter.value;
    const levelVal = levelFilter.value;

    filteredPIs = allPIs.filter(pi => {
      if (tierVal !== 'all' && pi.tierKey !== tierVal) return false;
      if (areaVal !== 'all' && pi.areaKey !== areaVal) return false;
      if (levelVal !== 'all' && pi.level !== levelVal) return false;
      return true;
    });

    renderBrowse();
    setupFlashcards();
  }

  // --- Browse ---
  function renderBrowse() {
    piListContainer.innerHTML = '';

    // Group by area
    const groups = new Map();
    filteredPIs.forEach(pi => {
      const key = `${pi.tierKey}|${pi.areaKey}`;
      if (!groups.has(key)) {
        groups.set(key, {
          tierKey: pi.tierKey,
          tierName: pi.tierName,
          areaName: pi.areaName,
          areaCode: pi.areaCode,
          pis: []
        });
      }
      groups.get(key).pis.push(pi);
    });

    if (groups.size === 0) {
      piListContainer.innerHTML = '<p style="text-align:center;color:#757575;padding:2rem;">No performance indicators match your filters.</p>';
      return;
    }

    for (const [, group] of groups) {
      const section = document.createElement('div');
      section.className = 'pi-area-group';

      const tierClass = group.tierKey === 'tier1' ? 'tier1' : 'tier2';
      const tierLabel = group.tierKey === 'tier1' ? 'Tier 1' : 'Tier 2';

      section.innerHTML = `
        <div class="pi-area-header">
          <h3>${escapeHtml(group.areaName)} <span class="tier-badge ${tierClass}">${tierLabel}</span></h3>
          <span class="pi-count">${group.pis.length} indicator${group.pis.length !== 1 ? 's' : ''}</span>
        </div>
        <div class="pi-area-items">
          ${group.pis.map(pi => `
            <div class="pi-item">
              <div class="pi-item-header">
                <span class="pi-item-text">${escapeHtml(pi.text)}</span>
                <span class="pi-level-badge ${pi.level}">${pi.level}</span>
              </div>
              <div class="pi-item-description">${escapeHtml(pi.description)}</div>
            </div>
          `).join('')}
        </div>
      `;

      // Toggle collapse
      const header = section.querySelector('.pi-area-header');
      const items = section.querySelector('.pi-area-items');
      header.addEventListener('click', () => {
        items.classList.toggle('collapsed');
      });

      piListContainer.appendChild(section);
    }
  }

  // --- Flashcards ---
  function setupFlashcards() {
    flashcardDeck = [...filteredPIs];
    flashcardIndex = 0;
    flashcard.classList.remove('flipped');
    showFlashcard();
  }

  function showFlashcard() {
    if (flashcardDeck.length === 0) {
      flashcardFrontText.textContent = 'No cards match your filters';
      flashcardBackText.textContent = '';
      flashcardAreaTag.textContent = '';
      flashcardCounter.textContent = '0 / 0';
      return;
    }

    const pi = flashcardDeck[flashcardIndex];
    flashcard.classList.remove('flipped');
    flashcardFrontText.textContent = pi.text;
    flashcardBackText.textContent = pi.description;
    flashcardAreaTag.textContent = `${pi.areaName} (${pi.level})`;
    flashcardCounter.textContent = `${flashcardIndex + 1} / ${flashcardDeck.length}`;
  }

  function navigateFlashcard(dir) {
    if (flashcardDeck.length === 0) return;
    flashcardIndex = (flashcardIndex + dir + flashcardDeck.length) % flashcardDeck.length;
    showFlashcard();
  }

  // --- Quiz ---
  function startQuiz() {
    const count = document.getElementById('quiz-count').value;
    const type = document.getElementById('quiz-type').value;

    if (filteredPIs.length < 4) {
      alert('Need at least 4 performance indicators for a quiz. Adjust your filters.');
      return;
    }

    const pool = [...filteredPIs];
    shuffleArray(pool);

    const numQuestions = count === 'all' ? pool.length : Math.min(parseInt(count), pool.length);
    quizQuestions = [];

    for (let i = 0; i < numQuestions; i++) {
      const pi = pool[i];
      let questionType = type;
      if (type === 'mixed') {
        const types = ['identify', 'describe', 'area'];
        questionType = types[Math.floor(Math.random() * types.length)];
      }

      quizQuestions.push(generateQuizQuestion(pi, questionType, pool));
    }

    quizIndex = 0;
    quizCorrect = 0;
    quizResults = [];

    quizSetup.classList.add('hidden');
    quizActive.classList.remove('hidden');
    quizResultsDiv.classList.add('hidden');

    showQuizQuestion();
  }

  function generateQuizQuestion(pi, type, pool) {
    const question = { pi, type, options: [] };

    if (type === 'identify') {
      question.prompt = `Which performance indicator matches this description?\n\n"${pi.description}"`;
      question.correctAnswer = pi.text;
      question.options = [pi.text];
      // Add 3 distractors
      const distractors = pool.filter(p => p.id !== pi.id);
      shuffleArray(distractors);
      for (let i = 0; i < 3 && i < distractors.length; i++) {
        question.options.push(distractors[i].text);
      }
    } else if (type === 'describe') {
      question.prompt = `What does this performance indicator mean?\n\n"${pi.text}"`;
      question.correctAnswer = pi.description;
      question.options = [pi.description];
      const distractors = pool.filter(p => p.id !== pi.id);
      shuffleArray(distractors);
      for (let i = 0; i < 3 && i < distractors.length; i++) {
        question.options.push(distractors[i].description);
      }
    } else if (type === 'area') {
      question.prompt = `Which instructional area does this performance indicator belong to?\n\n"${pi.text}"`;
      question.correctAnswer = pi.areaName;
      question.options = [pi.areaName];
      const otherAreas = [...new Set(pool.filter(p => p.areaName !== pi.areaName).map(p => p.areaName))];
      shuffleArray(otherAreas);
      for (let i = 0; i < 3 && i < otherAreas.length; i++) {
        question.options.push(otherAreas[i]);
      }
    }

    shuffleArray(question.options);
    return question;
  }

  function showQuizQuestion() {
    const q = quizQuestions[quizIndex];
    document.getElementById('quiz-progress-text').textContent = `Question ${quizIndex + 1} / ${quizQuestions.length}`;
    document.getElementById('quiz-progress-fill').style.width = `${((quizIndex) / quizQuestions.length) * 100}%`;
    document.getElementById('quiz-score-display').textContent = `Score: ${quizCorrect}/${quizIndex}`;

    document.getElementById('quiz-question').textContent = q.prompt;
    document.getElementById('quiz-feedback-area').classList.add('hidden');
    document.getElementById('quiz-next-btn').classList.add('hidden');

    const container = document.getElementById('quiz-options-container');
    container.innerHTML = '';

    q.options.forEach(opt => {
      const btn = document.createElement('button');
      btn.className = 'quiz-option';
      btn.textContent = opt;
      btn.addEventListener('click', () => handleQuizAnswer(btn, opt, q));
      container.appendChild(btn);
    });
  }

  function handleQuizAnswer(btn, answer, question) {
    const allBtns = document.querySelectorAll('.quiz-option');
    allBtns.forEach(b => {
      b.classList.add('disabled');
      if (b.textContent === question.correctAnswer) {
        b.classList.add('correct');
      }
    });

    const isCorrect = answer === question.correctAnswer;
    if (isCorrect) {
      quizCorrect++;
      btn.classList.add('correct');
    } else {
      btn.classList.add('incorrect');
    }

    quizResults.push({
      question: question.prompt,
      correct: isCorrect,
      yourAnswer: answer,
      correctAnswer: question.correctAnswer
    });

    const feedback = document.getElementById('quiz-feedback-area');
    feedback.classList.remove('hidden', 'correct', 'incorrect');
    feedback.classList.add(isCorrect ? 'correct' : 'incorrect');
    feedback.textContent = isCorrect
      ? 'Correct!'
      : `Incorrect. The correct answer is: ${question.correctAnswer}`;

    document.getElementById('quiz-score-display').textContent = `Score: ${quizCorrect}/${quizIndex + 1}`;

    if (quizIndex < quizQuestions.length - 1) {
      document.getElementById('quiz-next-btn').classList.remove('hidden');
    } else {
      setTimeout(showQuizResults, 1500);
    }
  }

  function nextQuizQuestion() {
    quizIndex++;
    showQuizQuestion();
  }

  function showQuizResults() {
    quizActive.classList.add('hidden');
    quizResultsDiv.classList.remove('hidden');

    document.getElementById('quiz-final-score-value').textContent = quizCorrect;
    document.getElementById('quiz-final-total').textContent = quizQuestions.length;
    const pct = Math.round((quizCorrect / quizQuestions.length) * 100);
    document.getElementById('quiz-final-percent').textContent = `${pct}% correct`;

    const detail = document.getElementById('quiz-results-detail');
    detail.innerHTML = '';
    quizResults.forEach((r, i) => {
      const div = document.createElement('div');
      div.className = `quiz-result-item ${r.correct ? 'correct' : 'incorrect'}`;
      div.innerHTML = `
        <strong>Q${i + 1}:</strong> ${r.correct ? 'Correct' : 'Incorrect'}
        ${!r.correct ? `<br><small>Your answer: ${escapeHtml(truncate(r.yourAnswer, 80))}</small><br><small>Correct: ${escapeHtml(truncate(r.correctAnswer, 80))}</small>` : ''}
      `;
      detail.appendChild(div);
    });
  }

  // --- Utility ---
  function shuffleArray(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
  }

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  function truncate(text, len) {
    return text.length > len ? text.substring(0, len) + '...' : text;
  }

  // --- Start ---
  init();
})();
