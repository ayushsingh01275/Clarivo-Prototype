/* ==========================================================================
   Clarivo Reader Engine
   - Built-in study materials + custom user library (localStorage)
   - Live Typography, Font family (Sans / Serif / OpenDyslexic), Contrast, Focus Mode
   - Web Speech API Text-to-Speech with speed, voice & block highlighting
   - File import: .txt/.md, .pdf (PDF.js + scanned fallback), Handwritten Notes OCR (Tesseract.js)
   ========================================================================== */

(function () {
  // ==========================================================================
  // AI SUMMARY BACKEND CONFIGURATION (Cloudflare Worker + Gemini API)
  // Replace the placeholder endpoint URL below with your deployed Cloudflare Worker URL.
  // Expected POST JSON: { "text": "...", "style": "simple | academic | exam", "length": "short | medium | detailed" }
  // Expected 200 JSON:  { "summary": "..." }
  // ==========================================================================
  const AI_SUMMARY_CONFIG = {
    endpoint: 'https://clarivo-ai-summary.ayush-singh01275.workers.dev/api/summarize',
    timeoutMs: 120000,
    maxCharacters: 120000
  };

  const SETTINGS_KEY = 'clarivo_reader_settings';
  const LIBRARY_KEY = 'clarivo_user_library';
  const ACTIVE_DOC_KEY = 'clarivo_active_doc';

  const DEFAULT_SETTINGS = {
    fontSize: 18,
    lineHeight: 1.65,
    letterSpacing: 0,
    fontFamily: 'sans',
    highContrast: false,
    focusMode: false,
    ttsRate: 1.0,
    ttsVoice: ''
  };

  // Built-in study materials (aligned with Reader & Explore pages)
  const BUILTIN_DOCS = [
    {
      id: 'understanding-basics',
      chapter: 'Chapter 01',
      title: 'Understanding the Basics',
      category: 'Technology',
      pages: [
        [
          { type: 'p', text: 'Learning is a process of acquiring knowledge, skills and understanding through experience, study and exploration.' },
          { type: 'p', text: 'Every learner has a different way of processing information. A comfortable reading experience can make studying more accessible.' },
          { type: 'h3', text: 'Key Takeaways' },
          {
            type: 'ul',
            items: [
              'Learning can happen in different ways.',
              'Reading preferences are individual.',
              'Accessibility supports independent learning.'
            ]
          }
        ],
        [
          { type: 'p', text: 'Digital reading tools give students control over how text appears on screen. Adjusting text size, line spacing, and contrast reduces visual fatigue during long study sessions.' },
          { type: 'p', text: 'When combined with Text-to-Speech, learners can reinforce understanding by listening while following highlighted paragraphs.' },
          { type: 'h3', text: 'Try Customizing Now' },
          {
            type: 'ul',
            items: [
              'Switch to the Dyslexic font option in the right panel.',
              'Toggle Dark Mode or High Contrast for stronger visual clarity.',
              'Turn on Focus Mode and click any paragraph to highlight it.'
            ]
          }
        ],
        [
          { type: 'p', text: 'You can also bring your own study materials into Clarivo. Use the "+ Add Material" button to paste lecture notes, upload .txt or .pdf files, or scan handwritten notes with OCR.' },
          { type: 'p', text: 'All of your preferences and saved materials remain stored locally in your browser so you can resume right where you left off.' }
        ]
      ]
    },
    {
      id: 'intro-science',
      chapter: 'Science • Study Material',
      title: 'Introduction to Science',
      category: 'Science',
      pages: [
        [
          { type: 'p', text: 'Science is a systematic way of building and organizing knowledge about the natural world through observation, questioning, and experimentation.' },
          { type: 'p', text: 'Instead of accepting claims without evidence, scientific inquiry tests ideas against measurable observations so conclusions can be verified and improved over time.' },
          { type: 'h3', text: 'Core Steps of the Scientific Method' },
          {
            type: 'ul',
            items: [
              'Observe a phenomenon and ask a clear question.',
              'Form a testable hypothesis to explain what might happen.',
              'Run controlled experiments and record evidence carefully.',
              'Analyze results and share findings for peer review.'
            ]
          }
        ],
        [
          { type: 'p', text: 'Modern science spans physics, chemistry, biology, and earth sciences. Each branch uses shared principles of measurement, reproducibility, and logical reasoning.' },
          { type: 'p', text: 'Accessible study formats help every student engage with scientific concepts without barriers caused by dense textbook layouts.' }
        ]
      ]
    },
    {
      id: 'digital-learning',
      chapter: 'Technology • Study Material',
      title: 'Digital Learning Basics',
      category: 'Technology',
      pages: [
        [
          { type: 'p', text: 'Digital learning uses computers, tablets, and web technologies to deliver flexible educational content that students can explore at their own pace.' },
          { type: 'p', text: 'Under the vision of Digital Bharat for Inclusive Learning, accessible interfaces ensure that students with visual impairments, reading differences, or auditory preferences are never left behind.' },
          { type: 'h3', text: 'Pillars of Accessible EdTech' },
          {
            type: 'ul',
            items: [
              'Perceivable text with customizable contrast and sizing.',
              'Operable navigation that works cleanly with a keyboard.',
              'Multi-modal support combining visual reading with audio narration.'
            ]
          }
        ],
        [
          { type: 'p', text: 'By separating raw study content from rigid fixed layouts, platforms like Clarivo allow one document to serve many different learning styles.' }
        ]
      ]
    },
    {
      id: 'math-essentials',
      chapter: 'Mathematics • Study Material',
      title: 'Mathematics Essentials',
      category: 'Mathematics',
      pages: [
        [
          { type: 'p', text: 'Mathematics is the study of numbers, patterns, structures, and logical relationships. It provides a universal language for describing quantities and change.' },
          { type: 'p', text: 'Clear spacing between symbols and lines is especially important in mathematics, where closely packed digits or steps can easily be misread.' },
          { type: 'h3', text: 'Foundational Areas' },
          {
            type: 'ul',
            items: [
              'Arithmetic: operations with whole numbers, fractions, and ratios.',
              'Algebra: using variables to represent unknown quantities and rules.',
              'Geometry: reasoning about shapes, angles, area, and space.'
            ]
          }
        ],
        [
          { type: 'p', text: 'Tip: Increase letter spacing slightly in Reading Settings when reviewing formulas or multi-step numerical problems to keep every character distinct.' }
        ]
      ]
    }
  ];

  // Configure PDF.js worker if loaded
  if (window.pdfjsLib) {
    window.pdfjsLib.GlobalWorkerOptions.workerSrc =
      'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  }

  let settings = loadSettings();
  let userDocs = loadUserDocs();
  let currentDoc = null;
  let currentPageIdx = 0;

  // TTS State
  let ttsActive = false;
  let ttsSpeaking = false;
  let ttsTarget = 'reader';
  let ttsQueue = [];
  let ttsIndex = 0;

  // AI Summary State
  let activeWorkspaceMode = 'read';
  let summaryStyle = 'simple';
  let summaryLength = 'medium';
  let lastSummaryRaw = '';
  let summaryAbortController = null;

  function loadSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      return raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : { ...DEFAULT_SETTINGS };
    } catch (e) {
      return { ...DEFAULT_SETTINGS };
    }
  }

  function saveSettings() {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch (e) {}
  }

  function loadUserDocs() {
    try {
      const raw = localStorage.getItem(LIBRARY_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }

  function saveUserDocs() {
    try {
      localStorage.setItem(LIBRARY_KEY, JSON.stringify(userDocs));
    } catch (e) {}
  }

  function getAllDocs() {
    return [...userDocs, ...BUILTIN_DOCS];
  }

  function chunkPlainTextIntoPages(text) {
    const paragraphs = text
      .split(/\r?\n\s*\r?\n|\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    if (paragraphs.length === 0) {
      return [[{ type: 'p', text: 'No readable text found in this document.' }]];
    }

    const pages = [];
    let currentBlocks = [];
    let charCount = 0;

    paragraphs.forEach((para) => {
      currentBlocks.push({ type: 'p', text: para });
      charCount += para.length;
      if (currentBlocks.length >= 6 || charCount >= 1100) {
        pages.push(currentBlocks);
        currentBlocks = [];
        charCount = 0;
      }
    });

    if (currentBlocks.length > 0) {
      pages.push(currentBlocks);
    }
    return pages;
  }

  function padZero(num) {
    return num < 10 ? '0' + num : String(num);
  }

  // DOM References
  const chapterEl = document.getElementById('reader-chapter');
  const titleEl = document.getElementById('reader-title');
  const contentEl = document.getElementById('reader-content');
  const editorStatusEl = document.getElementById('editor-status');
  const prevPageBtn = document.getElementById('prev-page-btn');
  const nextPageBtn = document.getElementById('next-page-btn');
  const pageIndicatorEl = document.getElementById('page-indicator');
  const summaryOutputEl = document.getElementById('summary-output');

  function updateEmptyStates() {
    if (titleEl) {
      titleEl.classList.toggle('is-empty', titleEl.textContent.trim() === '');
    }
    if (contentEl) {
      contentEl.classList.toggle('is-empty', contentEl.textContent.trim() === '');
    }
  }

  function setEditorStatus(label) {
    if (editorStatusEl) {
      editorStatusEl.textContent = label;
    }
  }

  function serializeContentBlocks() {
    if (!contentEl) return [{ type: 'p', text: '' }];
    const blocks = [];

    contentEl.childNodes.forEach((node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        const text = node.textContent.replace(/\u00a0/g, ' ').trim();
        if (text) blocks.push({ type: 'p', text });
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;

      const tag = node.tagName.toUpperCase();
      if (tag === 'H3') {
        const text = node.textContent.trim();
        if (text) blocks.push({ type: 'h3', text });
      } else if (tag === 'UL' || tag === 'OL') {
        const items = Array.from(node.querySelectorAll('li'))
          .map((li) => li.textContent.trim())
          .filter(Boolean);
        if (items.length > 0) blocks.push({ type: 'ul', items });
      } else {
        const text = node.textContent.replace(/\u00a0/g, ' ').trim();
        if (text) blocks.push({ type: 'p', text });
      }
    });

    return blocks.length > 0 ? blocks : [{ type: 'p', text: '' }];
  }

  function ensureEditableCustomDoc() {
    if (!currentDoc || currentDoc.isCustom) return;
    const cloned = {
      id: 'user-' + Date.now(),
      chapter: (currentDoc.chapter || 'Study Material') + ' (Edited)',
      title: currentDoc.title,
      category: 'Personal',
      isCustom: true,
      pages: JSON.parse(JSON.stringify(currentDoc.pages))
    };
    userDocs.unshift(cloned);
    currentDoc = cloned;
    chapterEl.textContent = cloned.chapter;
    try {
      localStorage.setItem(ACTIVE_DOC_KEY, cloned.id);
    } catch (e) {}
  }

  function syncEditsFromDOM() {
    if (!currentDoc || !contentEl) return;
    ensureEditableCustomDoc();
    currentDoc.title = (titleEl.textContent || '').trim() || 'Untitled Notes';
    currentDoc.pages[currentPageIdx] = serializeContentBlocks();
    currentDoc.extractionWarning = '';
    saveUserDocs();
    updateEmptyStates();
    setEditorStatus('Saved');
    if (lastSummaryRaw) {
      resetSummaryDisplayForNewDoc();
    } else {
      updateSummaryDocumentHeader();
    }
  }

  function updateActiveFocusParagraph() {
    if (!contentEl) return;
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    let node = sel.anchorNode;
    while (node && node !== contentEl) {
      if (node.nodeType === Node.ELEMENT_NODE && node.tagName.toUpperCase() === 'P') {
        contentEl.querySelectorAll('p').forEach((el) => el.classList.remove('focus-active'));
        node.classList.add('focus-active');
        return;
      }
      node = node.parentNode;
    }
  }

  function insertPlainTextAtSelection(plainText) {
    if (document.queryCommandSupported && document.queryCommandSupported('insertText')) {
      document.execCommand('insertText', false, plainText);
      return;
    }
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return;
    const range = sel.getRangeAt(0);
    range.deleteContents();
    const textNode = document.createTextNode(plainText);
    range.insertNode(textNode);
    range.setStartAfter(textNode);
    range.collapse(true);
    sel.removeAllRanges();
    sel.addRange(range);
    syncEditsFromDOM();
  }

  function renderCurrentPage() {
    if (!currentDoc || !contentEl) return;

    stopSpeech();

    const totalPages = currentDoc.pages.length;
    if (currentPageIdx < 0) currentPageIdx = 0;
    if (currentPageIdx >= totalPages) currentPageIdx = totalPages - 1;

    chapterEl.textContent = currentDoc.chapter || 'Study Material';
    titleEl.textContent = currentDoc.title || '';

    contentEl.innerHTML = '';
    const blocks = currentDoc.pages[currentPageIdx] || [];

    blocks.forEach((block, idx) => {
      if (block.type === 'h3') {
        const h3 = document.createElement('h3');
        h3.textContent = block.text;
        contentEl.appendChild(h3);
      } else if (block.type === 'ul') {
        const ul = document.createElement('ul');
        (block.items || []).forEach((item) => {
          const li = document.createElement('li');
          li.textContent = item;
          ul.appendChild(li);
        });
        contentEl.appendChild(ul);
      } else {
        const p = document.createElement('p');
        if (block.text) {
          p.textContent = block.text;
        } else {
          p.appendChild(document.createElement('br'));
        }
        p.dataset.blockIndex = String(idx);
        contentEl.appendChild(p);
      }
    });

    if (contentEl.childNodes.length === 0) {
      const p = document.createElement('p');
      p.appendChild(document.createElement('br'));
      contentEl.appendChild(p);
    }

    // Highlight first paragraph in Focus Mode
    const firstP = contentEl.querySelector('p');
    if (firstP) firstP.classList.add('focus-active');

    updateEmptyStates();
    setEditorStatus('Editable');

    pageIndicatorEl.textContent = `Page ${padZero(currentPageIdx + 1)} of ${padZero(totalPages)}`;
    prevPageBtn.disabled = currentPageIdx === 0;
    nextPageBtn.disabled = currentPageIdx >= totalPages - 1;
  }

  function clearReaderWorkspace() {
    stopSpeech();
    if (currentDoc && currentDoc.isCustom && currentDoc.chapter === 'Scratchpad') {
      currentDoc.title = '';
      currentDoc.extractionWarning = '';
      currentDoc.pages = [[{ type: 'p', text: '' }]];
      currentPageIdx = 0;
      saveUserDocs();
      renderCurrentPage();
      resetSummaryDisplayForNewDoc();
    } else {
      const blankDoc = {
        id: 'user-' + Date.now(),
        chapter: 'Scratchpad',
        title: '',
        category: 'Personal',
        isCustom: true,
        pages: [[{ type: 'p', text: '' }]]
      };
      userDocs.unshift(blankDoc);
      saveUserDocs();
      openDocument(blankDoc.id);
    }
    setEditorStatus('Cleared — start typing');
    if (contentEl) {
      contentEl.focus();
    }
  }

  function openDocument(docId) {
    const found = getAllDocs().find((d) => d.id === docId) || BUILTIN_DOCS[0];
    currentDoc = found;
    currentPageIdx = 0;
    try {
      localStorage.setItem(ACTIVE_DOC_KEY, found.id);
    } catch (e) {}
    renderCurrentPage();
    resetSummaryDisplayForNewDoc();
  }

  function applySettingsToUI() {
    if (!contentEl) return;

    [contentEl, summaryOutputEl].forEach((el) => {
      if (!el) return;
      el.style.fontSize = settings.fontSize + 'px';
      el.style.lineHeight = String(settings.lineHeight);
      el.style.letterSpacing = settings.letterSpacing + 'px';
      el.classList.remove('font-sans', 'font-serif', 'font-dyslexic');
      el.classList.add('font-' + settings.fontFamily);
    });

    document.getElementById('font-size-val').textContent = settings.fontSize + 'px';
    document.getElementById('line-height-val').textContent = settings.lineHeight.toFixed(2);
    document.getElementById('letter-spacing-val').textContent = settings.letterSpacing.toFixed(1) + 'px';

    document.querySelectorAll('.font-choice-btn[data-font]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-font') === settings.fontFamily);
    });

    document.body.classList.toggle('high-contrast', Boolean(settings.highContrast));
    const hcSwitch = document.getElementById('hc-switch');
    hcSwitch.setAttribute('aria-checked', String(Boolean(settings.highContrast)));
    hcSwitch.closest('.toggle-row').classList.toggle('is-on', Boolean(settings.highContrast));

    document.body.classList.toggle('focus-mode', Boolean(settings.focusMode));
    const focusSwitch = document.getElementById('focus-switch');
    focusSwitch.setAttribute('aria-checked', String(Boolean(settings.focusMode)));
    focusSwitch.closest('.toggle-row').classList.toggle('is-on', Boolean(settings.focusMode));

    const ttsRateEl = document.getElementById('tts-rate');
    const ttsRateValEl = document.getElementById('tts-rate-val');
    if (ttsRateEl && ttsRateValEl) {
      ttsRateEl.value = String(settings.ttsRate);
      ttsRateValEl.textContent = settings.ttsRate.toFixed(1) + 'x';
    }
  }

  // ==========================================================================
  // Text-to-Speech (Web Speech API)
  // ==========================================================================
  function populateVoices() {
    const voiceSelect = document.getElementById('tts-voice');
    if (!voiceSelect || !('speechSynthesis' in window)) return;

    const voices = window.speechSynthesis.getVoices();
    voiceSelect.innerHTML = '';
    if (voices.length === 0) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = 'Default browser voice';
      voiceSelect.appendChild(opt);
      return;
    }

    voices.forEach((voice) => {
      const opt = document.createElement('option');
      opt.value = voice.name;
      opt.textContent = `${voice.name} (${voice.lang})`;
      if (settings.ttsVoice && voice.name === settings.ttsVoice) {
        opt.selected = true;
      }
      voiceSelect.appendChild(opt);
    });
  }

  function clearSpeechHighlight() {
    [contentEl, summaryOutputEl].forEach((container) => {
      if (!container) return;
      container.querySelectorAll('.tts-active-block').forEach((el) => el.classList.remove('tts-active-block'));
    });
  }

  function stopSpeech() {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    ttsSpeaking = false;
    ttsQueue = [];
    ttsIndex = 0;
    clearSpeechHighlight();
    const playBtn = document.getElementById('tts-play-btn');
    if (playBtn) playBtn.textContent = 'Play';
    const summaryTtsBtn = document.getElementById('tts-summary-btn');
    if (summaryTtsBtn) summaryTtsBtn.textContent = 'Read summary aloud';
  }

  function speakNextBlock() {
    if (!ttsSpeaking || ttsIndex >= ttsQueue.length) {
      stopSpeech();
      return;
    }

    clearSpeechHighlight();
    const entry = ttsQueue[ttsIndex];
    if (entry.el) {
      entry.el.classList.add('tts-active-block');
      entry.el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    const utterance = new SpeechSynthesisUtterance(entry.text);
    utterance.rate = settings.ttsRate || 1.0;

    if (settings.ttsVoice) {
      const match = window.speechSynthesis.getVoices().find((v) => v.name === settings.ttsVoice);
      if (match) utterance.voice = match;
    }

    utterance.onend = () => {
      if (!ttsSpeaking) return;
      ttsIndex += 1;
      speakNextBlock();
    };

    utterance.onerror = () => {
      stopSpeech();
    };

    window.speechSynthesis.speak(utterance);
  }

  function startSpeechForContainer(container, targetMode) {
    if (!('speechSynthesis' in window)) {
      alert('Text-to-Speech is not supported in this browser.');
      return;
    }

    if (ttsSpeaking && ttsTarget === targetMode) {
      stopSpeech();
      return;
    }

    if (!container) return;
    const nodes = Array.from(container.querySelectorAll('h2, h3, p, li'));
    const nextQueue = nodes
      .map((el) => ({ el, text: el.textContent.trim() }))
      .filter((item) => item.text.length > 0);

    if (nextQueue.length === 0) return;

    stopSpeech();
    ttsTarget = targetMode;
    ttsQueue = nextQueue;
    ttsSpeaking = true;
    ttsIndex = 0;

    if (targetMode === 'summary') {
      const summaryTtsBtn = document.getElementById('tts-summary-btn');
      if (summaryTtsBtn) summaryTtsBtn.textContent = 'Stop reading';
    } else {
      const playBtn = document.getElementById('tts-play-btn');
      if (playBtn) playBtn.textContent = 'Pause / Stop';
    }
    speakNextBlock();
  }

  function toggleSpeechPlay() {
    const targetContainer = activeWorkspaceMode === 'summary' && summaryOutputEl && summaryOutputEl.textContent.trim()
      ? summaryOutputEl
      : contentEl;
    const targetMode = targetContainer === summaryOutputEl ? 'summary' : 'reader';
    startSpeechForContainer(targetContainer, targetMode);
  }

  // ==========================================================================
  // Library Rendering & Adding Custom Documents
  // ==========================================================================
  function saveAndOpenCustomDoc(title, rawText, sourceLabel, extractionWarning) {
    const cleanTitle = (title || '').trim() || 'Untitled Study Material';
    const doc = {
      id: 'user-' + Date.now(),
      chapter: sourceLabel || 'Custom Material',
      title: cleanTitle,
      category: 'Personal',
      isCustom: true,
      extractionWarning: extractionWarning || '',
      pages: chunkPlainTextIntoPages(rawText)
    };
    userDocs.unshift(doc);
    saveUserDocs();
    openDocument(doc.id);
    window.ClarivoModal.close('add-material-modal');
  }

  function renderLibraryModal() {
    const listEl = document.getElementById('library-list');
    if (!listEl) return;
    listEl.innerHTML = '';

    getAllDocs().forEach((doc) => {
      const row = document.createElement('div');
      row.className = 'library-item';

      const info = document.createElement('div');
      const title = document.createElement('p');
      title.className = 'library-item-title';
      title.textContent = doc.title || 'Untitled Notes';

      const meta = document.createElement('span');
      meta.className = 'library-item-meta';
      meta.textContent = `${doc.chapter} • ${doc.pages.length} page(s)`;

      info.appendChild(title);
      info.appendChild(meta);

      const actions = document.createElement('div');
      actions.style.display = 'flex';
      actions.style.gap = '8px';

      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'btn btn-primary btn-sm';
      openBtn.textContent = currentDoc && currentDoc.id === doc.id ? 'Reading' : 'Open';
      openBtn.addEventListener('click', () => {
        openDocument(doc.id);
        window.ClarivoModal.close('library-modal');
      });
      actions.appendChild(openBtn);

      if (doc.isCustom) {
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn btn-outline btn-sm';
        delBtn.textContent = 'Delete';
        delBtn.addEventListener('click', () => {
          userDocs = userDocs.filter((d) => d.id !== doc.id);
          saveUserDocs();
          if (currentDoc && currentDoc.id === doc.id) {
            openDocument(BUILTIN_DOCS[0].id);
          }
          renderLibraryModal();
        });
        actions.appendChild(delBtn);
      }

      row.appendChild(info);
      row.appendChild(actions);
      listEl.appendChild(row);
    });
  }

  // ==========================================================================
  // File Processing (.TXT / .MD / .PDF) & Handwritten OCR
  // ==========================================================================
  async function handleFileUpload(file) {
    if (!file) return;
    const progressWrap = document.getElementById('file-progress-wrap');
    const progressLabel = document.getElementById('file-progress-label');
    const progressFill = document.getElementById('file-progress-fill');
    const fileStatus = document.getElementById('file-status');

    fileStatus.style.display = 'none';
    progressWrap.classList.add('visible');
    progressFill.style.width = '15%';

    const ext = file.name.split('.').pop().toLowerCase();
    const baseName = file.name.replace(/\.[^/.]+$/, '');

    try {
      if (ext === 'txt' || ext === 'md' || file.type === 'text/plain') {
        progressLabel.textContent = 'Reading text file...';
        const text = await file.text();
        if (!text || !text.trim()) {
          throw new Error('This text file is empty and contains no readable text.');
        }
        progressFill.style.width = '100%';
        saveAndOpenCustomDoc(baseName, text, 'Uploaded Text');
        return;
      }

      if (ext === 'pdf' || file.type === 'application/pdf') {
        if (!window.pdfjsLib) {
          throw new Error('PDF reader library could not be loaded. Check your internet connection.');
        }

        progressLabel.textContent = 'Loading PDF pages...';
        const buffer = await file.arrayBuffer();
        const pdf = await window.pdfjsLib.getDocument({ data: buffer }).promise;
        let combinedText = '';

        for (let pageNum = 1; pageNum <= pdf.numPages; pageNum += 1) {
          progressLabel.textContent = `Extracting page ${pageNum} of ${pdf.numPages}...`;
          progressFill.style.width = Math.round((pageNum / pdf.numPages) * 100) + '%';

          const page = await pdf.getPage(pageNum);
          const textContent = await page.getTextContent();
          const pageText = textContent.items.map((item) => item.str).join(' ').trim();
          if (pageText) {
            combinedText += pageText + '\n\n';
          }
        }

        if (combinedText.trim().length > 10) {
          saveAndOpenCustomDoc(baseName, combinedText, 'Uploaded PDF');
        } else {
          // Scanned PDF fallback: render first page to canvas and run OCR
          if (!window.Tesseract) {
            throw new Error('This PDF contains scanned images and no selectable text.');
          }
          progressLabel.textContent = 'Scanned PDF detected — running OCR on page 1...';
          const page1 = await pdf.getPage(1);
          const viewport = page1.getViewport({ scale: 1.8 });
          const canvas = document.getElementById('ocr-canvas');
          canvas.width = viewport.width;
          canvas.height = viewport.height;
          await page1.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;

          const result = await window.Tesseract.recognize(canvas, 'eng', {
            logger: (m) => {
              if (m.status === 'recognizing text') {
                progressFill.style.width = Math.round((m.progress || 0) * 100) + '%';
              }
            }
          });
          const ocrText = (result.data && result.data.text ? result.data.text : '').trim();
          if (ocrText.length < 15) {
            throw new Error('OCR could not extract readable text from this scanned PDF. Try a clearer scan or upload an image in Handwritten Notes (OCR).');
          }
          const partialWarning = pdf.numPages > 1
            ? `Scanned PDF detected: OCR extracted text from page 1 of ${pdf.numPages}. Review the text before summarizing.`
            : '';
          saveAndOpenCustomDoc(baseName, ocrText, 'Scanned PDF (OCR)', partialWarning);
        }
        return;
      }

      throw new Error('Unsupported file type. Please choose a .pdf or .txt file.');
    } catch (err) {
      progressWrap.classList.remove('visible');
      fileStatus.textContent = err.message || 'Could not process this file.';
      fileStatus.style.display = 'block';
    }
  }

  function preprocessImageForOCR(img, enhanceContrast) {
    const canvas = document.getElementById('ocr-canvas');
    const ctx = canvas.getContext('2d');
    const maxDim = 1800;
    let width = img.naturalWidth || img.width;
    let height = img.naturalHeight || img.height;

    if (width > maxDim || height > maxDim) {
      const ratio = Math.min(maxDim / width, maxDim / height);
      width = Math.round(width * ratio);
      height = Math.round(height * ratio);
    }

    canvas.width = width;
    canvas.height = height;
    ctx.drawImage(img, 0, 0, width, height);

    if (enhanceContrast) {
      const imageData = ctx.getImageData(0, 0, width, height);
      const data = imageData.data;
      const contrast = 1.45;
      for (let i = 0; i < data.length; i += 4) {
        const gray = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        const boosted = Math.max(0, Math.min(255, (gray - 128) * contrast + 128));
        data[i] = boosted;
        data[i + 1] = boosted;
        data[i + 2] = boosted;
      }
      ctx.putImageData(imageData, 0, 0);
    }

    return canvas;
  }

  async function handleHandwrittenOCR(file) {
    if (!file) return;
    const previewRow = document.getElementById('ocr-preview-row');
    const thumb = document.getElementById('ocr-thumb');
    const statusText = document.getElementById('ocr-status-text');
    const progressFill = document.getElementById('ocr-progress-fill');
    const resultWrap = document.getElementById('ocr-result-wrap');
    const outputText = document.getElementById('ocr-output-text');
    const titleInput = document.getElementById('ocr-title');
    const enhanceCheck = document.getElementById('ocr-enhance-check');

    previewRow.style.display = 'flex';
    resultWrap.style.display = 'none';
    progressFill.style.width = '5%';
    statusText.textContent = 'Preparing handwritten note image...';

    const imageUrl = URL.createObjectURL(file);
    thumb.src = imageUrl;
    titleInput.value = file.name.replace(/\.[^/.]+$/, '') || 'Handwritten Notes';

    try {
      if (!window.Tesseract) {
        throw new Error('OCR engine failed to load. Check your internet connection.');
      }

      const img = new Image();
      img.src = imageUrl;
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
      });

      const canvas = preprocessImageForOCR(img, enhanceCheck && enhanceCheck.checked);

      const result = await window.Tesseract.recognize(canvas, 'eng', {
        logger: (info) => {
          if (info.status === 'recognizing text') {
            const pct = Math.round((info.progress || 0) * 100);
            progressFill.style.width = pct + '%';
            statusText.textContent = `Recognizing handwriting (${pct}%)...`;
          } else if (info.status) {
            statusText.textContent = info.status + '...';
          }
        }
      });

      const extracted = (result.data && result.data.text ? result.data.text : '').trim();
      const ocrOpenBtn = document.getElementById('ocr-open-btn');
      if (extracted.length < 10) {
        progressFill.style.width = '100%';
        statusText.textContent = 'OCR could not extract clear text. Try a brighter, sharper photo or type/edit below.';
        outputText.value = extracted;
        if (ocrOpenBtn) ocrOpenBtn.dataset.ocrWarning = 'OCR extraction produced very little readable text. Please review or edit the text before summarizing.';
      } else {
        progressFill.style.width = '100%';
        statusText.textContent = 'OCR complete — review or edit below before opening.';
        outputText.value = extracted;
        if (ocrOpenBtn) ocrOpenBtn.dataset.ocrWarning = '';
      }
      resultWrap.style.display = 'block';
    } catch (err) {
      statusText.textContent = err.message || 'OCR processing failed.';
    } finally {
      URL.revokeObjectURL(imageUrl);
    }
  }

  // ==========================================================================
  // AI Summary Mode (Frontend Contract for Cloudflare Worker + Gemini API)
  // ==========================================================================
  const SUMMARY_STYLE_HINTS = {
    simple: 'Explains the material in clear, beginner-friendly language.',
    academic: 'Preserves technical terminology with formal, structured explanations.',
    exam: 'Highlights key concepts, definitions, formulas, and points for revision.'
  };

  const SUMMARY_STYLE_LABELS = {
    simple: 'Simple English',
    academic: 'Academic',
    exam: 'Exam-focused'
  };

  const SUMMARY_LENGTH_LABELS = {
    short: 'Short',
    medium: 'Medium',
    detailed: 'Detailed'
  };

  function isSummaryEndpointConfigured() {
    const url = (AI_SUMMARY_CONFIG.endpoint || '').trim();
    if (!url || url.includes('YOUR-WORKER-URL')) return false;
    return /^https?:\/\/.+/i.test(url);
  }

  function getFullDocumentText() {
    if (!currentDoc) return '';
    const pageTexts = currentDoc.pages.map((pageBlocks, idx) => {
      const blocks = idx === currentPageIdx && contentEl ? serializeContentBlocks() : pageBlocks;
      return (blocks || [])
        .map((block) => {
          if (block.type === 'ul') {
            return (block.items || []).map((item) => `- ${item}`).join('\n');
          }
          return block.text || '';
        })
        .filter((line) => line.trim().length > 0)
        .join('\n\n');
    });

    const combined = pageTexts.filter(Boolean).join('\n\n').trim();
    if (
      combined === 'No readable text found in this document.' ||
      combined === 'No text recognized.' ||
      combined === 'No readable text detected. Try a clearer, well-lit photo of your notes.'
    ) {
      return '';
    }
    return combined;
  }

  function updateSummaryDocumentHeader() {
    const docTitleEl = document.getElementById('summary-doc-title');
    const docMetaEl = document.getElementById('summary-doc-meta');
    const noticeEl = document.getElementById('summary-notice');
    const generateBtn = document.getElementById('generate-summary-btn');
    const regenerateBtn = document.getElementById('regenerate-summary-btn');
    if (!docTitleEl || !docMetaEl || !noticeEl || !currentDoc) return;

    const fullText = getFullDocumentText();
    const wordCount = fullText ? fullText.split(/\s+/).filter(Boolean).length : 0;
    const charCount = fullText.length;
    const pageCount = currentDoc.pages.length;
    const sourceLabel = currentDoc.chapter || 'Reader Content';

    const hasValidContent = Boolean(fullText && charCount >= 20);
    const withinLimit = charCount <= AI_SUMMARY_CONFIG.maxCharacters;
    const isLoading = Boolean(summaryAbortController);
    const canSummarize = hasValidContent && withinLimit && !isLoading;

    if (generateBtn) {
      generateBtn.disabled = !canSummarize;
      generateBtn.setAttribute('aria-disabled', String(!canSummarize));
    }
    if (regenerateBtn) {
      regenerateBtn.disabled = !canSummarize;
      regenerateBtn.setAttribute('aria-disabled', String(!canSummarize));
    }

    docTitleEl.textContent = (titleEl && titleEl.textContent.trim()) || currentDoc.title || 'Untitled Notes';
    docMetaEl.textContent = `${sourceLabel} • ${pageCount} page${pageCount === 1 ? '' : 's'} • ${wordCount.toLocaleString()} words • ${charCount.toLocaleString()} characters`;

    const notices = [];
    if (!isSummaryEndpointConfigured()) {
      notices.push('AI Summary is not connected yet. Add your Cloudflare Worker URL in AI_SUMMARY_CONFIG.endpoint inside reader.js to enable live summaries.');
    }
    if (currentDoc.extractionWarning) {
      notices.push(currentDoc.extractionWarning);
    }
    if (!hasValidContent) {
      notices.push('Reader has no readable content yet. Type directly in the Reader, paste text, or upload a PDF, TXT, or handwritten note (OCR) to enable AI Summary.');
    } else if (!withinLimit) {
      notices.push(`This content (${charCount.toLocaleString()} characters) exceeds the configured limit of ${AI_SUMMARY_CONFIG.maxCharacters.toLocaleString()} characters and will not be silently truncated.`);
    }

    if (notices.length > 0) {
      noticeEl.textContent = notices.join(' ');
      noticeEl.hidden = false;
    } else {
      noticeEl.textContent = '';
      noticeEl.hidden = true;
    }
  }

  function setSummaryUIState(state, errorMessage) {
    const loadingEl = document.getElementById('summary-loading');
    const errorEl = document.getElementById('summary-error');
    const errorTextEl = document.getElementById('summary-error-text');
    const resultCardEl = document.getElementById('summary-result-card');
    const generateBtn = document.getElementById('generate-summary-btn');
    const regenerateBtn = document.getElementById('regenerate-summary-btn');

    if (loadingEl) loadingEl.hidden = state !== 'loading';
    if (errorEl) errorEl.hidden = state !== 'error';
    if (resultCardEl) resultCardEl.hidden = state !== 'success';

    if (state === 'loading') {
      if (generateBtn) generateBtn.disabled = true;
      if (regenerateBtn) regenerateBtn.disabled = true;
    }

    if (state === 'error' && errorTextEl) {
      errorTextEl.textContent = errorMessage || 'An unexpected error occurred while generating the summary.';
    }
  }

  function resetSummaryDisplayForNewDoc() {
    if (summaryAbortController) {
      summaryAbortController.abort();
      summaryAbortController = null;
    }
    lastSummaryRaw = '';
    if (summaryOutputEl) summaryOutputEl.innerHTML = '';
    setSummaryUIState('idle');
    updateSummaryDocumentHeader();
  }

  function appendInlineSummaryNodes(parent, text) {
    const pattern = /(\*\*[^*]+\*\*|`[^`]+`)/g;
    let lastIndex = 0;
    let match;

    while ((match = pattern.exec(text)) !== null) {
      if (match.index > lastIndex) {
        parent.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
      }
      const token = match[0];
      if (token.startsWith('**') && token.endsWith('**')) {
        const strong = document.createElement('strong');
        strong.className = 'summary-term';
        strong.textContent = token.slice(2, -2);
        parent.appendChild(strong);
      } else if (token.startsWith('`') && token.endsWith('`')) {
        const code = document.createElement('code');
        code.textContent = token.slice(1, -1);
        parent.appendChild(code);
      }
      lastIndex = pattern.lastIndex;
    }

    if (lastIndex < text.length) {
      parent.appendChild(document.createTextNode(text.slice(lastIndex)));
    }
  }

  function renderFormattedSummary(rawSummary) {
    if (!summaryOutputEl) return;
    summaryOutputEl.innerHTML = '';

    const lines = rawSummary.replace(/\r\n/g, '\n').split('\n');
    let listEl = null;
    let listTag = null;
    let paragraphBuffer = [];

    const flushParagraph = () => {
      if (paragraphBuffer.length === 0) return;
      const p = document.createElement('p');
      appendInlineSummaryNodes(p, paragraphBuffer.join(' '));
      summaryOutputEl.appendChild(p);
      paragraphBuffer = [];
    };

    const flushList = () => {
      if (listEl) {
        summaryOutputEl.appendChild(listEl);
        listEl = null;
        listTag = null;
      }
    };

    lines.forEach((rawLine) => {
      const line = rawLine.trim();
      if (!line) {
        flushParagraph();
        flushList();
        return;
      }

      const headingMatch = line.match(/^(#{1,3})\s+(.+)$/);
      const boldHeadingMatch = line.match(/^\*\*([^*]{2,80})\*\*:?$/);
      const bulletMatch = line.match(/^[-*•]\s+(.+)$/);
      const orderedMatch = line.match(/^\d+[.)]\s+(.+)$/);

      if (headingMatch) {
        flushParagraph();
        flushList();
        const tag = headingMatch[1].length <= 2 ? 'h2' : 'h3';
        const h = document.createElement(tag);
        h.textContent = headingMatch[2].replace(/\*\*/g, '').trim();
        summaryOutputEl.appendChild(h);
      } else if (boldHeadingMatch) {
        flushParagraph();
        flushList();
        const h3 = document.createElement('h3');
        h3.textContent = boldHeadingMatch[1].trim();
        summaryOutputEl.appendChild(h3);
      } else if (bulletMatch) {
        flushParagraph();
        if (listTag !== 'ul') {
          flushList();
          listEl = document.createElement('ul');
          listTag = 'ul';
        }
        const li = document.createElement('li');
        appendInlineSummaryNodes(li, bulletMatch[1].trim());
        listEl.appendChild(li);
      } else if (orderedMatch) {
        flushParagraph();
        if (listTag !== 'ol') {
          flushList();
          listEl = document.createElement('ol');
          listTag = 'ol';
        }
        const li = document.createElement('li');
        appendInlineSummaryNodes(li, orderedMatch[1].trim());
        listEl.appendChild(li);
      } else {
        flushList();
        paragraphBuffer.push(line);
      }
    });

    flushParagraph();
    flushList();

    if (!summaryOutputEl.textContent.trim()) {
      const p = document.createElement('p');
      p.textContent = rawSummary.trim();
      summaryOutputEl.appendChild(p);
    }
  }

  async function generateAISummary() {
    stopSpeech();
    updateSummaryDocumentHeader();

    const fullText = getFullDocumentText();
    if (!fullText || fullText.length < 20) {
      setSummaryUIState('error', 'There is not enough readable text to summarize. Upload a PDF or TXT file, paste text, or run OCR first.');
      return;
    }

    if (fullText.length > AI_SUMMARY_CONFIG.maxCharacters) {
      setSummaryUIState(
        'error',
        `Document text (${fullText.length.toLocaleString()} characters) exceeds the maximum configured payload (${AI_SUMMARY_CONFIG.maxCharacters.toLocaleString()} characters). Split the document into smaller sections rather than generating an incomplete summary.`
      );
      return;
    }

    if (!isSummaryEndpointConfigured()) {
      setSummaryUIState(
        'error',
        'AI Summary is not connected yet. Replace AI_SUMMARY_CONFIG.endpoint in reader.js with your deployed Cloudflare Worker URL (/api/summarize).'
      );
      return;
    }

    if (summaryAbortController) {
      summaryAbortController.abort();
    }
    summaryAbortController = new AbortController();
    const timeoutId = setTimeout(() => {
      if (summaryAbortController) summaryAbortController.abort('timeout');
    }, AI_SUMMARY_CONFIG.timeoutMs);

    const loadingDesc = document.getElementById('summary-loading-desc');
    if (loadingDesc) {
      loadingDesc.textContent = `Requesting ${SUMMARY_STYLE_LABELS[summaryStyle]} (${SUMMARY_LENGTH_LABELS[summaryLength]}) summary…`;
    }
    setSummaryUIState('loading');

    try {
      const response = await fetch(AI_SUMMARY_CONFIG.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          text: fullText,
          style: summaryStyle,
          length: summaryLength
        }),
        signal: summaryAbortController.signal
      });

      let payload = null;
      try {
        payload = await response.json();
      } catch (parseErr) {
        payload = null;
      }

      if (!response.ok) {
        const serverMsg = payload && (payload.error || payload.message);
        throw new Error(serverMsg || `The summarization service returned an error (HTTP ${response.status}).`);
      }

      if (!payload || typeof payload.summary !== 'string' || !payload.summary.trim()) {
        throw new Error('The summarization service returned an invalid or empty response.');
      }

      lastSummaryRaw = payload.summary.trim();
      renderFormattedSummary(lastSummaryRaw);
      applySettingsToUI();

      const resultMetaEl = document.getElementById('summary-result-meta');
      if (resultMetaEl) {
        resultMetaEl.textContent = `${SUMMARY_STYLE_LABELS[summaryStyle]} • ${SUMMARY_LENGTH_LABELS[summaryLength]} • ${(titleEl && titleEl.textContent.trim()) || currentDoc.title || 'Untitled'}`;
      }

      setSummaryUIState('success');
      if (summaryOutputEl) summaryOutputEl.focus();
    } catch (err) {
      if (err && err.name === 'AbortError') {
        if (summaryAbortController && summaryAbortController.signal.reason === 'timeout') {
          setSummaryUIState('error', 'The request timed out before the server finished summarizing. Please try again.');
        } else {
          setSummaryUIState('idle');
        }
      } else {
        setSummaryUIState('error', (err && err.message) || 'Network error while reaching the summarization service.');
      }
    } finally {
      clearTimeout(timeoutId);
      summaryAbortController = null;
      updateSummaryDocumentHeader();
    }
  }

  function switchWorkspaceMode(mode) {
    activeWorkspaceMode = mode === 'summary' ? 'summary' : 'read';
    stopSpeech();

    const readPanel = document.getElementById('read-mode-panel');
    const summaryPanel = document.getElementById('ai-summary-section');
    const readTab = document.getElementById('mode-read-btn');
    const summaryTab = document.getElementById('mode-summary-btn');
    const sideSummaryBtn = document.getElementById('open-summary-side');

    const isSummary = activeWorkspaceMode === 'summary';
    if (readPanel) readPanel.hidden = isSummary;
    if (summaryPanel) summaryPanel.hidden = !isSummary;

    if (readTab) {
      readTab.classList.toggle('active', !isSummary);
      readTab.setAttribute('aria-selected', String(!isSummary));
    }
    if (summaryTab) {
      summaryTab.classList.toggle('active', isSummary);
      summaryTab.setAttribute('aria-selected', String(isSummary));
    }
    if (sideSummaryBtn) {
      sideSummaryBtn.classList.toggle('active', isSummary);
    }

    if (isSummary) {
      updateSummaryDocumentHeader();
    }
  }

  function openAddMaterialModalOnTab(tabId) {
    window.ClarivoModal.open('add-material-modal');
    if (!tabId) return;
    const targetBtn = document.querySelector(`.tab-btn[data-tab="${tabId}"]`);
    if (targetBtn) targetBtn.click();
  }

  // ==========================================================================
  // Initialization & Event Wiring
  // ==========================================================================
  document.addEventListener('DOMContentLoaded', () => {
    if (!contentEl) return;

    // Determine initial document from URL ?doc=... or localStorage
    const params = new URLSearchParams(window.location.search);
    const paramDoc = params.get('doc');
    const savedDocId = (() => {
      try {
        return localStorage.getItem(ACTIVE_DOC_KEY);
      } catch (e) {
        return null;
      }
    })();

    openDocument(paramDoc || savedDocId || BUILTIN_DOCS[0].id);
    applySettingsToUI();

    // Inline editing & Clear Reader
    if (titleEl) {
      titleEl.addEventListener('input', syncEditsFromDOM);
      titleEl.addEventListener('paste', (e) => {
        e.preventDefault();
        const plain = (e.clipboardData || window.clipboardData).getData('text/plain').replace(/\r?\n/g, ' ');
        insertPlainTextAtSelection(plain);
      });
    }

    if (contentEl) {
      contentEl.addEventListener('input', () => {
        if (ttsSpeaking) stopSpeech();
        syncEditsFromDOM();
      });
      contentEl.addEventListener('click', updateActiveFocusParagraph);
      contentEl.addEventListener('keyup', updateActiveFocusParagraph);
      contentEl.addEventListener('paste', (e) => {
        e.preventDefault();
        const plain = (e.clipboardData || window.clipboardData).getData('text/plain');
        insertPlainTextAtSelection(plain);
      });
    }

    const clearReaderBtn = document.getElementById('clear-reader-btn');
    if (clearReaderBtn) {
      clearReaderBtn.addEventListener('click', clearReaderWorkspace);
    }

    // Pagination
    prevPageBtn.addEventListener('click', () => {
      currentPageIdx -= 1;
      renderCurrentPage();
    });

    nextPageBtn.addEventListener('click', () => {
      currentPageIdx += 1;
      renderCurrentPage();
    });

    // Typography steppers
    document.getElementById('font-dec-btn').addEventListener('click', () => {
      settings.fontSize = Math.max(13, settings.fontSize - 2);
      saveSettings();
      applySettingsToUI();
    });

    document.getElementById('font-inc-btn').addEventListener('click', () => {
      settings.fontSize = Math.min(30, settings.fontSize + 2);
      saveSettings();
      applySettingsToUI();
    });

    document.getElementById('lh-dec-btn').addEventListener('click', () => {
      settings.lineHeight = Math.max(1.2, Number((settings.lineHeight - 0.15).toFixed(2)));
      saveSettings();
      applySettingsToUI();
    });

    document.getElementById('lh-inc-btn').addEventListener('click', () => {
      settings.lineHeight = Math.min(2.4, Number((settings.lineHeight + 0.15).toFixed(2)));
      saveSettings();
      applySettingsToUI();
    });

    document.getElementById('ls-dec-btn').addEventListener('click', () => {
      settings.letterSpacing = Math.max(-0.5, Number((settings.letterSpacing - 0.5).toFixed(1)));
      saveSettings();
      applySettingsToUI();
    });

    document.getElementById('ls-inc-btn').addEventListener('click', () => {
      settings.letterSpacing = Math.min(4.0, Number((settings.letterSpacing + 0.5).toFixed(1)));
      saveSettings();
      applySettingsToUI();
    });

    document.querySelectorAll('.font-choice-btn[data-font]').forEach((btn) => {
      btn.addEventListener('click', () => {
        settings.fontFamily = btn.getAttribute('data-font');
        saveSettings();
        applySettingsToUI();
      });
    });

    // Accessibility switches
    const ttsSwitch = document.getElementById('tts-switch');
    const ttsPanel = document.getElementById('tts-panel');
    ttsSwitch.addEventListener('click', () => {
      ttsActive = !ttsActive;
      ttsSwitch.setAttribute('aria-checked', String(ttsActive));
      ttsSwitch.closest('.toggle-row').classList.toggle('is-on', ttsActive);
      ttsPanel.classList.toggle('open', ttsActive);
      if (!ttsActive) stopSpeech();
    });

    document.getElementById('tts-play-btn').addEventListener('click', toggleSpeechPlay);
    document.getElementById('tts-stop-btn').addEventListener('click', stopSpeech);

    document.getElementById('tts-rate').addEventListener('input', (e) => {
      settings.ttsRate = Number(e.target.value);
      document.getElementById('tts-rate-val').textContent = settings.ttsRate.toFixed(1) + 'x';
      saveSettings();
    });

    document.getElementById('tts-voice').addEventListener('change', (e) => {
      settings.ttsVoice = e.target.value;
      saveSettings();
    });

    if ('speechSynthesis' in window) {
      populateVoices();
      window.speechSynthesis.onvoiceschanged = populateVoices;
    }

    document.getElementById('dark-switch').addEventListener('click', () => {
      window.ClarivoTheme.toggle();
    });

    document.getElementById('hc-switch').addEventListener('click', () => {
      settings.highContrast = !settings.highContrast;
      saveSettings();
      applySettingsToUI();
    });

    document.getElementById('focus-switch').addEventListener('click', () => {
      settings.focusMode = !settings.focusMode;
      saveSettings();
      applySettingsToUI();
    });

    document.getElementById('reset-settings-btn').addEventListener('click', () => {
      settings = { ...DEFAULT_SETTINGS };
      saveSettings();
      applySettingsToUI();
      stopSpeech();
    });

    // Left menu & Topbar triggers
    const openAdd = () => openAddMaterialModalOnTab();
    document.getElementById('open-add-modal-top').addEventListener('click', openAdd);
    document.getElementById('open-add-modal-side').addEventListener('click', openAdd);

    document.getElementById('open-summary-top').addEventListener('click', () => switchWorkspaceMode('summary'));
    document.getElementById('open-summary-side').addEventListener('click', () => switchWorkspaceMode('summary'));
    document.getElementById('mode-read-btn').addEventListener('click', () => switchWorkspaceMode('read'));
    document.getElementById('mode-summary-btn').addEventListener('click', () => switchWorkspaceMode('summary'));

    const summaryUploadBtn = document.getElementById('summary-upload-btn');
    if (summaryUploadBtn) {
      summaryUploadBtn.addEventListener('click', () => openAddMaterialModalOnTab('tab-paste'));
    }

    // AI Summary style & length selectors
    const styleHintEl = document.getElementById('summary-style-hint');
    document.querySelectorAll('.summary-option-btn[data-summary-style]').forEach((btn) => {
      btn.addEventListener('click', () => {
        summaryStyle = btn.getAttribute('data-summary-style');
        document.querySelectorAll('.summary-option-btn[data-summary-style]').forEach((b) => {
          const active = b === btn;
          b.classList.toggle('active', active);
          b.setAttribute('aria-checked', String(active));
        });
        if (styleHintEl && SUMMARY_STYLE_HINTS[summaryStyle]) {
          styleHintEl.textContent = SUMMARY_STYLE_HINTS[summaryStyle];
        }
      });
    });

    document.querySelectorAll('.summary-option-btn[data-summary-length]').forEach((btn) => {
      btn.addEventListener('click', () => {
        summaryLength = btn.getAttribute('data-summary-length');
        document.querySelectorAll('.summary-option-btn[data-summary-length]').forEach((b) => {
          const active = b === btn;
          b.classList.toggle('active', active);
          b.setAttribute('aria-checked', String(active));
        });
      });
    });

    document.getElementById('generate-summary-btn').addEventListener('click', generateAISummary);
    document.getElementById('retry-summary-btn').addEventListener('click', generateAISummary);
    document.getElementById('regenerate-summary-btn').addEventListener('click', generateAISummary);

    document.getElementById('cancel-summary-btn').addEventListener('click', () => {
      if (summaryAbortController) {
        summaryAbortController.abort('user');
      }
    });

    const copySummaryBtn = document.getElementById('copy-summary-btn');
    copySummaryBtn.addEventListener('click', async () => {
      const textToCopy = (summaryOutputEl && summaryOutputEl.innerText ? summaryOutputEl.innerText : lastSummaryRaw).trim();
      if (!textToCopy) return;
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(textToCopy);
        } else {
          const temp = document.createElement('textarea');
          temp.value = textToCopy;
          document.body.appendChild(temp);
          temp.select();
          document.execCommand('copy');
          document.body.removeChild(temp);
        }
        copySummaryBtn.textContent = 'Copied!';
        setTimeout(() => {
          copySummaryBtn.textContent = 'Copy summary';
        }, 2000);
      } catch (err) {
        alert('Could not copy automatically. Please select and copy the summary text manually.');
      }
    });

    document.getElementById('tts-summary-btn').addEventListener('click', () => {
      startSpeechForContainer(summaryOutputEl, 'summary');
    });

    const openLib = () => {
      renderLibraryModal();
      window.ClarivoModal.open('library-modal');
    };
    document.getElementById('open-library-top').addEventListener('click', openLib);
    document.getElementById('open-library-side').addEventListener('click', openLib);

    document.getElementById('library-add-btn').addEventListener('click', () => {
      window.ClarivoModal.close('library-modal');
      openAdd();
    });

    const scrollToSettings = () => {
      const panel = document.getElementById('settings-panel');
      if (panel) panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    document.getElementById('focus-settings-top').addEventListener('click', scrollToSettings);
    document.getElementById('focus-settings-side').addEventListener('click', scrollToSettings);

    // Add Material Modal Tabs
    document.querySelectorAll('.tab-btn[data-tab]').forEach((tabBtn) => {
      tabBtn.addEventListener('click', () => {
        const target = tabBtn.getAttribute('data-tab');
        document.querySelectorAll('.tab-btn').forEach((b) => {
          const active = b === tabBtn;
          b.classList.toggle('active', active);
          b.setAttribute('aria-selected', String(active));
        });
        document.querySelectorAll('.tab-panel').forEach((panel) => {
          panel.classList.toggle('active', panel.id === target);
        });
      });
    });

    // Paste text submission
    document.getElementById('paste-submit-btn').addEventListener('click', () => {
      const title = document.getElementById('paste-title').value;
      const body = document.getElementById('paste-body').value;
      if (!body.trim()) {
        alert('Please paste or type some text first.');
        return;
      }
      saveAndOpenCustomDoc(title || 'Pasted Study Notes', body, 'Pasted Text');
      document.getElementById('paste-title').value = '';
      document.getElementById('paste-body').value = '';
    });

    // Dropzone helper for PDF/TXT and OCR
    function setupDropzone(dropzoneId, inputId, handler) {
      const zone = document.getElementById(dropzoneId);
      const input = document.getElementById(inputId);

      zone.addEventListener('click', () => input.click());
      zone.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          input.click();
        }
      });

      zone.addEventListener('dragover', (e) => {
        e.preventDefault();
        zone.classList.add('dragover');
      });

      zone.addEventListener('dragleave', () => zone.classList.remove('dragover'));

      zone.addEventListener('drop', (e) => {
        e.preventDefault();
        zone.classList.remove('dragover');
        if (e.dataTransfer.files && e.dataTransfer.files[0]) {
          handler(e.dataTransfer.files[0]);
        }
      });

      input.addEventListener('change', () => {
        if (input.files && input.files[0]) {
          handler(input.files[0]);
          input.value = '';
        }
      });
    }

    setupDropzone('file-dropzone', 'doc-file-input', handleFileUpload);
    setupDropzone('ocr-dropzone', 'ocr-file-input', handleHandwrittenOCR);

    document.getElementById('ocr-open-btn').addEventListener('click', () => {
      const btn = document.getElementById('ocr-open-btn');
      const title = document.getElementById('ocr-title').value;
      const text = document.getElementById('ocr-output-text').value;
      if (!text.trim()) {
        alert('Please wait for OCR or enter some text before opening.');
        return;
      }
      const warning = btn && btn.dataset.ocrWarning ? btn.dataset.ocrWarning : '';
      saveAndOpenCustomDoc(title || 'Handwritten Notes', text, 'Handwritten OCR', warning);
    });
  });
})();
